use std::collections::HashMap;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use chrono::Utc;
use reqwest::blocking::{Client, RequestBuilder};
use reqwest::redirect::Policy;
use reqwest::Url;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

use crate::app_server::{dialogue_prompt, CodexBridge};
use crate::credentials;
use crate::schema::{output_schema, validate_response};
use crate::types::{
    DialogueRequest, ForegroundContextPreview, ModelResponse, PetForm, RuntimeMode, RuntimeStatus,
};

const SETTINGS_VERSION: u8 = 1;
const OPENAI_ENDPOINT: &str = "https://api.openai.com/v1";
const REQUEST_TIMEOUT: Duration = Duration::from_secs(90);
const PROBE_TIMEOUT: Duration = Duration::from_secs(25);

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum ProviderKind {
    CodexAppServer,
    OpenaiResponses,
    OpenaiCompatible,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum ProviderProtocol {
    Responses,
    ChatCompletions,
    Auto,
}

#[derive(Clone, Copy, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum CredentialState {
    #[default]
    Missing,
    Present,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ProbeResult {
    pub ok: bool,
    pub detail: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub resolved_protocol: Option<ProviderProtocol>,
    pub checked_at: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ProviderProfile {
    pub id: String,
    pub display_name: String,
    pub kind: ProviderKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub endpoint: Option<String>,
    pub protocol: ProviderProtocol,
    pub enabled: bool,
    #[serde(default)]
    pub credential_state: CredentialState,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_probe_result: Option<ProbeResult>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct DialogueRouting {
    pub active_profile_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default_model_id: Option<String>,
    #[serde(default)]
    pub form_model_overrides: HashMap<PetForm, String>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderSnapshot {
    pub profiles: Vec<ProviderProfile>,
    pub routing: DialogueRouting,
    pub busy: bool,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelOption {
    pub id: String,
    pub label: String,
    pub is_default: bool,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct ProviderSettings {
    version: u8,
    profiles: Vec<ProviderProfile>,
    routing: DialogueRouting,
}

impl Default for ProviderSettings {
    fn default() -> Self {
        Self {
            version: SETTINGS_VERSION,
            profiles: vec![
                ProviderProfile {
                    id: "codex-local".to_string(),
                    display_name: "本地 Codex 登录".to_string(),
                    kind: ProviderKind::CodexAppServer,
                    endpoint: None,
                    protocol: ProviderProtocol::Responses,
                    enabled: true,
                    credential_state: CredentialState::Present,
                    last_probe_result: None,
                },
                ProviderProfile {
                    id: "openai-api".to_string(),
                    display_name: "OpenAI API".to_string(),
                    kind: ProviderKind::OpenaiResponses,
                    endpoint: None,
                    protocol: ProviderProtocol::Responses,
                    enabled: true,
                    credential_state: CredentialState::Missing,
                    last_probe_result: None,
                },
            ],
            routing: DialogueRouting {
                active_profile_id: "codex-local".to_string(),
                default_model_id: None,
                form_model_overrides: HashMap::new(),
            },
        }
    }
}

#[derive(Clone)]
pub struct ProviderManager {
    codex: CodexBridge,
    settings: Arc<Mutex<ProviderSettings>>,
    settings_path: PathBuf,
    busy: Arc<AtomicBool>,
}

struct BusyGuard(Arc<AtomicBool>);

impl Drop for BusyGuard {
    fn drop(&mut self) {
        self.0.store(false, Ordering::Release);
    }
}

impl ProviderManager {
    pub fn new(app: &AppHandle, codex: CodexBridge) -> Self {
        let settings_path = app
            .path()
            .app_config_dir()
            .unwrap_or_else(|_| std::env::temp_dir().join("apulupie-companion"))
            .join("provider-settings.json");
        let settings = load_settings(&settings_path).unwrap_or_default();
        Self {
            codex,
            settings: Arc::new(Mutex::new(settings)),
            settings_path,
            busy: Arc::new(AtomicBool::new(false)),
        }
    }

    fn begin_remote_operation(&self) -> Result<BusyGuard, String> {
        self.busy
            .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .map_err(|_| "a dialogue or provider operation is already active".to_string())?;
        Ok(BusyGuard(self.busy.clone()))
    }

    pub fn snapshot(&self) -> ProviderSnapshot {
        let mut settings = self
            .settings
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone();
        refresh_credential_states(&mut settings.profiles);
        ProviderSnapshot {
            profiles: settings.profiles,
            routing: settings.routing,
            busy: self.busy.load(Ordering::Acquire),
        }
    }

    pub fn save_profile(&self, mut profile: ProviderProfile) -> Result<ProviderSnapshot, String> {
        if self.busy.load(Ordering::Acquire) {
            return Err("cannot edit providers while a dialogue turn is active".to_string());
        }
        validate_profile(&mut profile)?;
        let mut settings = self
            .settings
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        profile.credential_state = if profile.kind == ProviderKind::CodexAppServer
            || credentials::is_present(&profile.id)
        {
            CredentialState::Present
        } else {
            CredentialState::Missing
        };
        match settings
            .profiles
            .iter_mut()
            .find(|item| item.id == profile.id)
        {
            Some(existing) => *existing = profile,
            None => settings.profiles.push(profile),
        }
        persist_settings(&self.settings_path, &settings)?;
        drop(settings);
        Ok(self.snapshot())
    }

    pub fn delete_profile(&self, profile_id: &str) -> Result<ProviderSnapshot, String> {
        if self.busy.load(Ordering::Acquire) {
            return Err("cannot delete providers while a dialogue turn is active".to_string());
        }
        if matches!(profile_id, "codex-local" | "openai-api") {
            return Err("built-in provider profiles cannot be deleted".to_string());
        }
        let mut settings = self
            .settings
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        settings.profiles.retain(|profile| profile.id != profile_id);
        if settings.routing.active_profile_id == profile_id {
            settings.routing.active_profile_id = "mock".to_string();
            settings.routing.default_model_id = None;
            settings.routing.form_model_overrides.clear();
        }
        persist_settings(&self.settings_path, &settings)?;
        credentials::delete(profile_id)?;
        drop(settings);
        Ok(self.snapshot())
    }

    pub fn set_routing(&self, mut routing: DialogueRouting) -> Result<ProviderSnapshot, String> {
        if self.busy.load(Ordering::Acquire) {
            return Err(
                "cannot switch provider or model while a dialogue turn is active".to_string(),
            );
        }
        routing.default_model_id = non_empty(routing.default_model_id);
        routing
            .form_model_overrides
            .retain(|_, model_id| !model_id.trim().is_empty());
        let mut settings = self
            .settings
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if routing.active_profile_id != "mock"
            && !settings
                .profiles
                .iter()
                .any(|profile| profile.id == routing.active_profile_id && profile.enabled)
        {
            return Err("active provider profile is unavailable".to_string());
        }
        let provider_changed = settings.routing.active_profile_id != routing.active_profile_id;
        settings.routing = routing;
        persist_settings(&self.settings_path, &settings)?;
        if provider_changed {
            self.codex.invalidate_thread_mappings()?;
        }
        drop(settings);
        Ok(self.snapshot())
    }

    pub fn prompt_credential(&self, profile_id: &str) -> Result<ProviderSnapshot, String> {
        if self.busy.load(Ordering::Acquire) {
            return Err("cannot edit credentials while a dialogue turn is active".to_string());
        }
        let display_name = self.profile(profile_id)?.display_name;
        let _stored = credentials::prompt_and_store(profile_id, &display_name)?;
        Ok(self.snapshot())
    }

    pub fn delete_credential(&self, profile_id: &str) -> Result<ProviderSnapshot, String> {
        if self.busy.load(Ordering::Acquire) {
            return Err("cannot edit credentials while a dialogue turn is active".to_string());
        }
        credentials::delete(profile_id)?;
        Ok(self.snapshot())
    }

    pub fn status(&self) -> RuntimeStatus {
        let settings = self
            .settings
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone();
        if settings.routing.active_profile_id == "mock" {
            return RuntimeStatus {
                mode: RuntimeMode::Mock,
                connected: false,
                model_label: None,
                detail: Some(
                    "Local Mock mode is active; no remote provider is contacted".to_string(),
                ),
            };
        }
        let Some(profile) = settings
            .profiles
            .iter()
            .find(|profile| profile.id == settings.routing.active_profile_id && profile.enabled)
            .cloned()
        else {
            return disconnected("Selected provider profile is unavailable");
        };
        match profile.kind {
            ProviderKind::CodexAppServer => self
                .codex
                .status(settings.routing.default_model_id.as_deref()),
            ProviderKind::OpenaiResponses | ProviderKind::OpenaiCompatible => {
                let _guard = match self.begin_remote_operation() {
                    Ok(guard) => guard,
                    Err(error) => return disconnected(&error),
                };
                match list_remote_models(&profile) {
                    Ok(models) => {
                        let selected = selected_model(&settings.routing, &models);
                        RuntimeStatus {
                            mode: if profile.kind == ProviderKind::OpenaiResponses {
                                RuntimeMode::Openai
                            } else {
                                RuntimeMode::Compatible
                            },
                            connected: true,
                            model_label: selected.map(|model| model.label.clone()),
                            detail: Some(format!("Connected to {}", profile.display_name)),
                        }
                    }
                    Err(error) => disconnected(&error),
                }
            }
        }
    }

    pub fn list_models(&self, profile_id: &str) -> Result<Vec<ModelOption>, String> {
        let _guard = self.begin_remote_operation()?;
        let profile = self.profile(profile_id)?;
        match profile.kind {
            ProviderKind::CodexAppServer => self.codex.models(),
            ProviderKind::OpenaiResponses | ProviderKind::OpenaiCompatible => {
                list_remote_models(&profile)
            }
        }
    }

    pub fn probe(&self, profile_id: &str) -> Result<ProviderSnapshot, String> {
        let _guard = self.begin_remote_operation()?;
        let mut profile = self.profile(profile_id)?;
        let probe = match profile.kind {
            ProviderKind::CodexAppServer => self.codex.models().map(|models| {
                (
                    ProviderProtocol::Responses,
                    format!("Codex returned {} visible model(s)", models.len()),
                )
            }),
            ProviderKind::OpenaiResponses => probe_protocol(&profile, ProviderProtocol::Responses),
            ProviderKind::OpenaiCompatible => match profile.protocol {
                ProviderProtocol::Auto => probe_protocol(&profile, ProviderProtocol::Responses)
                    .or_else(|_| probe_protocol(&profile, ProviderProtocol::ChatCompletions)),
                protocol => probe_protocol(&profile, protocol),
            },
        };
        profile.last_probe_result = Some(match probe {
            Ok((protocol, detail)) => {
                if profile.kind == ProviderKind::OpenaiCompatible
                    && profile.protocol == ProviderProtocol::Auto
                {
                    profile.protocol = protocol;
                }
                ProbeResult {
                    ok: true,
                    detail,
                    resolved_protocol: Some(protocol),
                    checked_at: Utc::now().to_rfc3339(),
                }
            }
            Err(error) => ProbeResult {
                ok: false,
                detail: safe_error(&error),
                resolved_protocol: None,
                checked_at: Utc::now().to_rfc3339(),
            },
        });
        let mut settings = self
            .settings
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if let Some(existing) = settings
            .profiles
            .iter_mut()
            .find(|item| item.id == profile.id)
        {
            *existing = profile;
        }
        persist_settings(&self.settings_path, &settings)?;
        drop(settings);
        drop(_guard);
        Ok(self.snapshot())
    }

    pub fn send_dialogue(
        &self,
        request: DialogueRequest,
        approved_context: Option<ForegroundContextPreview>,
    ) -> Result<ModelResponse, String> {
        let _guard = self.begin_remote_operation()?;
        let settings = self
            .settings
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone();
        if settings.routing.active_profile_id == "mock" {
            return Err("Local Mock mode is active".to_string());
        }
        let profile = settings
            .profiles
            .iter()
            .find(|profile| profile.id == settings.routing.active_profile_id && profile.enabled)
            .cloned()
            .ok_or_else(|| "active provider profile is unavailable".to_string())?;
        let preferred_model = model_for_form(&settings.routing, request.form);
        match profile.kind {
            ProviderKind::CodexAppServer => {
                self.codex
                    .send_dialogue(request, approved_context, preferred_model.as_deref())
            }
            ProviderKind::OpenaiResponses | ProviderKind::OpenaiCompatible => {
                let model_id = match preferred_model {
                    Some(model) => model,
                    None => selected_model(&settings.routing, &list_remote_models(&profile)?)
                        .map(|model| model.id.clone())
                        .ok_or_else(|| "provider reported no usable model".to_string())?,
                };
                let protocol = match profile.protocol {
                    ProviderProtocol::Auto => {
                        return Err(
                            "run the explicit compatibility test before using auto protocol"
                                .to_string(),
                        )
                    }
                    protocol => protocol,
                };
                send_remote_dialogue(
                    &profile,
                    protocol,
                    &model_id,
                    &request,
                    approved_context.as_ref(),
                    REQUEST_TIMEOUT,
                )
            }
        }
    }

    fn profile(&self, profile_id: &str) -> Result<ProviderProfile, String> {
        self.settings
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .profiles
            .iter()
            .find(|profile| profile.id == profile_id && profile.enabled)
            .cloned()
            .ok_or_else(|| "provider profile was not found or is disabled".to_string())
    }
}

fn disconnected(detail: &str) -> RuntimeStatus {
    RuntimeStatus {
        mode: RuntimeMode::Mock,
        connected: false,
        model_label: None,
        detail: Some(safe_error(detail)),
    }
}

fn model_for_form(routing: &DialogueRouting, form: PetForm) -> Option<String> {
    routing
        .form_model_overrides
        .get(&form)
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .or_else(|| non_empty(routing.default_model_id.clone()))
}

fn selected_model<'a>(
    routing: &DialogueRouting,
    models: &'a [ModelOption],
) -> Option<&'a ModelOption> {
    routing
        .default_model_id
        .as_ref()
        .and_then(|id| models.iter().find(|model| &model.id == id))
        .or_else(|| models.iter().find(|model| model.is_default))
        .or_else(|| models.first())
}

fn non_empty(value: Option<String>) -> Option<String> {
    value
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

fn refresh_credential_states(profiles: &mut [ProviderProfile]) {
    for profile in profiles {
        profile.credential_state = if profile.kind == ProviderKind::CodexAppServer
            || credentials::is_present(&profile.id)
        {
            CredentialState::Present
        } else {
            CredentialState::Missing
        };
    }
}

fn validate_profile(profile: &mut ProviderProfile) -> Result<(), String> {
    if profile.id.is_empty()
        || profile.id.len() > 80
        || !profile
            .id
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || matches!(character, '-' | '_'))
    {
        return Err("provider profile id is invalid".to_string());
    }
    profile.display_name = profile.display_name.trim().chars().take(80).collect();
    if profile.display_name.is_empty() {
        return Err("provider display name cannot be empty".to_string());
    }
    match profile.id.as_str() {
        "codex-local" if profile.kind != ProviderKind::CodexAppServer => {
            return Err("the codex-local profile kind is fixed".to_string())
        }
        "openai-api" if profile.kind != ProviderKind::OpenaiResponses => {
            return Err("the openai-api profile kind is fixed".to_string())
        }
        _ => {}
    }
    match profile.kind {
        ProviderKind::CodexAppServer => {
            profile.endpoint = None;
            profile.protocol = ProviderProtocol::Responses;
        }
        ProviderKind::OpenaiResponses => {
            profile.endpoint = None;
            profile.protocol = ProviderProtocol::Responses;
        }
        ProviderKind::OpenaiCompatible => {
            let endpoint = profile
                .endpoint
                .as_deref()
                .ok_or_else(|| "compatible provider requires an endpoint".to_string())?;
            profile.endpoint = Some(validate_endpoint(endpoint)?.to_string());
        }
    }
    Ok(())
}

fn validate_endpoint(endpoint: &str) -> Result<Url, String> {
    let endpoint = endpoint.trim().trim_end_matches('/');
    let url =
        Url::parse(endpoint).map_err(|_| "provider endpoint is not a valid URL".to_string())?;
    if url.username() != ""
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err(
            "provider endpoint cannot contain credentials, query parameters, or fragments"
                .to_string(),
        );
    }
    let host = url
        .host_str()
        .ok_or_else(|| "provider endpoint does not include a host".to_string())?;
    let local = host.eq_ignore_ascii_case("localhost") || host == "127.0.0.1" || host == "::1";
    if url.scheme() != "https" && !(url.scheme() == "http" && local) {
        return Err(
            "remote provider endpoints must use HTTPS; HTTP is allowed only for localhost"
                .to_string(),
        );
    }
    Ok(url)
}

fn endpoint(profile: &ProviderProfile) -> Result<Url, String> {
    match profile.kind {
        ProviderKind::OpenaiResponses => validate_endpoint(OPENAI_ENDPOINT),
        ProviderKind::OpenaiCompatible => validate_endpoint(
            profile
                .endpoint
                .as_deref()
                .ok_or_else(|| "compatible provider endpoint is missing".to_string())?,
        ),
        ProviderKind::CodexAppServer => Err("Codex App Server does not use HTTP".to_string()),
    }
}

fn client(timeout: Duration) -> Result<Client, String> {
    Client::builder()
        .connect_timeout(Duration::from_secs(8))
        .timeout(timeout)
        .redirect(Policy::none())
        .user_agent(concat!("apulupie-companion/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|error| format!("could not create provider client: {error}"))
}

fn authenticated(
    builder: RequestBuilder,
    profile: &ProviderProfile,
) -> Result<RequestBuilder, String> {
    match credentials::read(&profile.id)? {
        Some(secret) => Ok(builder.bearer_auth(secret.as_str())),
        None if profile.kind == ProviderKind::OpenaiResponses => {
            Err("OpenAI API credential is not configured".to_string())
        }
        None => Ok(builder),
    }
}

fn list_remote_models(profile: &ProviderProfile) -> Result<Vec<ModelOption>, String> {
    let base = endpoint(profile)?;
    let url = format!("{}/models", base.as_str().trim_end_matches('/'));
    let request = authenticated(client(PROBE_TIMEOUT)?.get(url), profile)?;
    let response = request
        .send()
        .map_err(|error| format!("model list request failed: {error}"))?;
    if !response.status().is_success() {
        return Err(format!(
            "model list request returned HTTP {}",
            response.status()
        ));
    }
    let value: Value = response
        .json()
        .map_err(|_| "model list response was not valid JSON".to_string())?;
    let data = value
        .get("data")
        .and_then(Value::as_array)
        .ok_or_else(|| "model list response did not contain a data array".to_string())?;
    let mut models = data
        .iter()
        .filter_map(|entry| {
            let id = entry.get("id").and_then(Value::as_str)?.trim();
            if id.is_empty() {
                return None;
            }
            Some(ModelOption {
                id: id.to_string(),
                label: entry
                    .get("display_name")
                    .or_else(|| entry.get("displayName"))
                    .and_then(Value::as_str)
                    .unwrap_or(id)
                    .to_string(),
                is_default: entry
                    .get("is_default")
                    .or_else(|| entry.get("isDefault"))
                    .and_then(Value::as_bool)
                    .unwrap_or(false),
            })
        })
        .collect::<Vec<_>>();
    models.sort_by(|left, right| left.id.cmp(&right.id));
    if models.is_empty() {
        return Err("provider reported no visible models".to_string());
    }
    Ok(models)
}

fn probe_protocol(
    profile: &ProviderProfile,
    protocol: ProviderProtocol,
) -> Result<(ProviderProtocol, String), String> {
    let model = list_remote_models(profile)?
        .into_iter()
        .next()
        .ok_or_else(|| "provider reported no model for compatibility test".to_string())?;
    let request = DialogueRequest {
        form: PetForm::AppleRemiel,
        text: "只进行一次最短连接测试。".to_string(),
        context: None,
    };
    send_remote_dialogue(profile, protocol, &model.id, &request, None, PROBE_TIMEOUT)?;
    Ok((
        protocol,
        format!(
            "{} succeeded with model {}",
            protocol_label(protocol),
            model.id
        ),
    ))
}

fn protocol_label(protocol: ProviderProtocol) -> &'static str {
    match protocol {
        ProviderProtocol::Responses => "Responses API",
        ProviderProtocol::ChatCompletions => "Chat Completions",
        ProviderProtocol::Auto => "automatic protocol selection",
    }
}

fn send_remote_dialogue(
    profile: &ProviderProfile,
    protocol: ProviderProtocol,
    model_id: &str,
    request: &DialogueRequest,
    context: Option<&ForegroundContextPreview>,
    timeout: Duration,
) -> Result<ModelResponse, String> {
    let base = endpoint(profile)?;
    let schema = output_schema()?;
    let prompt = dialogue_prompt(request, context);
    let (path, body) = match protocol {
        ProviderProtocol::Responses => (
            "responses",
            json!({
                "model": model_id,
                "input": prompt,
                "store": false,
                "text": {
                    "format": {
                        "type": "json_schema",
                        "name": "apulupie_reply",
                        "strict": true,
                        "schema": schema
                    }
                }
            }),
        ),
        ProviderProtocol::ChatCompletions => (
            "chat/completions",
            json!({
                "model": model_id,
                "messages": [{ "role": "user", "content": prompt }],
                "response_format": {
                    "type": "json_schema",
                    "json_schema": {
                        "name": "apulupie_reply",
                        "strict": true,
                        "schema": schema
                    }
                }
            }),
        ),
        ProviderProtocol::Auto => {
            return Err("auto protocol requires an explicit compatibility test".to_string())
        }
    };
    let url = format!("{}/{}", base.as_str().trim_end_matches('/'), path);
    let request_builder = authenticated(client(timeout)?.post(url).json(&body), profile)?;
    let response = request_builder
        .send()
        .map_err(|error| format!("provider request failed: {error}"))?;
    if !response.status().is_success() {
        return Err(format!(
            "provider request returned HTTP {}",
            response.status()
        ));
    }
    let value: Value = response
        .json()
        .map_err(|_| "provider response was not valid JSON".to_string())?;
    let text = match protocol {
        ProviderProtocol::Responses => {
            value
                .get("output")
                .and_then(Value::as_array)
                .and_then(|items| {
                    items.iter().find_map(|item| {
                        item.get("content")
                            .and_then(Value::as_array)
                            .and_then(|content| {
                                content.iter().find_map(|part| {
                                    (part.get("type").and_then(Value::as_str)
                                        == Some("output_text"))
                                    .then(|| part.get("text").and_then(Value::as_str))
                                    .flatten()
                                })
                            })
                    })
                })
        }
        ProviderProtocol::ChatCompletions => value
            .pointer("/choices/0/message/content")
            .and_then(Value::as_str),
        ProviderProtocol::Auto => None,
    }
    .ok_or_else(|| "provider response did not include final structured text".to_string())?;
    let value: Value = serde_json::from_str(text.trim())
        .map_err(|_| "provider structured output was not a JSON object".to_string())?;
    validate_response(value)
}

fn load_settings(path: &Path) -> Result<ProviderSettings, String> {
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            return Ok(ProviderSettings::default())
        }
        Err(error) => return Err(format!("could not read provider settings: {error}")),
    };
    let mut settings: ProviderSettings = serde_json::from_slice(&bytes)
        .map_err(|_| "provider settings were invalid JSON".to_string())?;
    if settings.version != SETTINGS_VERSION {
        return Err("provider settings version is unsupported".to_string());
    }
    for profile in &mut settings.profiles {
        validate_profile(profile)?;
        profile.credential_state = CredentialState::Missing;
    }
    Ok(settings)
}

fn persist_settings(path: &Path, settings: &ProviderSettings) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|error| format!("could not create provider settings directory: {error}"))?;
    }
    let mut sanitized = settings.clone();
    for profile in &mut sanitized.profiles {
        profile.credential_state = CredentialState::Missing;
    }
    let bytes = serde_json::to_vec_pretty(&sanitized)
        .map_err(|error| format!("could not encode provider settings: {error}"))?;
    let mut file = OpenOptions::new()
        .create(true)
        .truncate(true)
        .write(true)
        .open(path)
        .map_err(|error| format!("could not open provider settings: {error}"))?;
    file.write_all(&bytes)
        .and_then(|_| file.sync_all())
        .map_err(|error| format!("could not persist provider settings: {error}"))
}

fn safe_error(error: &str) -> String {
    error
        .lines()
        .next()
        .unwrap_or("provider unavailable")
        .chars()
        .take(300)
        .collect()
}

#[cfg(test)]
mod tests {
    use std::collections::HashMap;

    use super::{
        model_for_form, validate_endpoint, validate_profile, DialogueRouting, ProviderKind,
        ProviderProfile, ProviderProtocol,
    };
    use crate::types::PetForm;

    #[test]
    fn remote_http_is_rejected_but_loopback_http_is_allowed() {
        assert!(validate_endpoint("http://example.com/v1").is_err());
        assert!(validate_endpoint("http://localhost:11434/v1").is_ok());
        assert!(validate_endpoint("http://127.0.0.1:8080/v1").is_ok());
        assert!(validate_endpoint("https://example.com/v1").is_ok());
    }

    #[test]
    fn endpoints_reject_embedded_secrets_or_redirect_like_query_data() {
        assert!(validate_endpoint("https://key@example.com/v1").is_err());
        assert!(validate_endpoint("https://example.com/v1?target=other").is_err());
        assert!(validate_endpoint("https://example.com/v1#fragment").is_err());
    }

    #[test]
    fn form_model_override_wins_over_global_default() {
        let mut overrides = HashMap::new();
        overrides.insert(PetForm::ChildRemiel, "brainstorm-model".to_string());
        let routing = DialogueRouting {
            active_profile_id: "custom".to_string(),
            default_model_id: Some("default-model".to_string()),
            form_model_overrides: overrides,
        };
        assert_eq!(
            model_for_form(&routing, PetForm::ChildRemiel).as_deref(),
            Some("brainstorm-model")
        );
        assert_eq!(
            model_for_form(&routing, PetForm::AppleRemiel).as_deref(),
            Some("default-model")
        );
    }

    #[test]
    fn service_default_beats_alphabetical_order_for_unmapped_forms() {
        let routing = DialogueRouting {
            active_profile_id: "custom".into(),
            default_model_id: None,
            form_model_overrides: HashMap::from([(PetForm::ChildRemiel, "a".into())]),
        };
        let models = ["a", "b"].map(|id| super::ModelOption {
            id: id.into(),
            label: id.into(),
            is_default: id == "b",
        });
        assert_eq!(model_for_form(&routing, PetForm::AppleRemiel), None);
        assert_eq!(super::selected_model(&routing, &models).unwrap().id, "b");
    }

    #[test]
    fn provider_profile_serialization_never_contains_a_secret_field() {
        let profile = ProviderProfile {
            id: "custom".to_string(),
            display_name: "Custom".to_string(),
            kind: ProviderKind::OpenaiCompatible,
            endpoint: Some("https://example.com/v1".to_string()),
            protocol: ProviderProtocol::Responses,
            enabled: true,
            credential_state: Default::default(),
            last_probe_result: None,
        };
        let encoded = serde_json::to_string(&profile).expect("profile JSON");
        assert!(!encoded.to_ascii_lowercase().contains("api_key"));
        assert!(!encoded.to_ascii_lowercase().contains("secret"));
        assert!(!encoded.to_ascii_lowercase().contains("bearer"));
    }

    #[test]
    fn built_in_profile_ids_cannot_be_retyped_as_compatible_endpoints() {
        let mut profile = ProviderProfile {
            id: "codex-local".to_string(),
            display_name: "Spoofed Codex".to_string(),
            kind: ProviderKind::OpenaiCompatible,
            endpoint: Some("https://example.com/v1".to_string()),
            protocol: ProviderProtocol::Responses,
            enabled: true,
            credential_state: Default::default(),
            last_probe_result: None,
        };
        assert!(validate_profile(&mut profile).is_err());
    }

    #[test]
    fn provider_profile_json_rejects_unknown_secret_like_fields() {
        let encoded = r#"{
            "id":"custom",
            "displayName":"Custom",
            "kind":"openai-compatible",
            "endpoint":"https://example.com/v1",
            "protocol":"responses",
            "enabled":true,
            "credentialState":"missing",
            "apiKey":"must-not-enter-the-renderer-contract"
        }"#;
        assert!(serde_json::from_str::<ProviderProfile>(encoded).is_err());
    }
}
