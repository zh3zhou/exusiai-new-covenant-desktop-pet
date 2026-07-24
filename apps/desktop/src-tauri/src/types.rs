use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Deserialize, Eq, Hash, PartialEq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum PetForm {
    NewCovenantAngel,
    ChildRemiel,
    AppleRemiel,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DialogueRequest {
    pub form: PetForm,
    pub text: String,
    pub context: Option<ForegroundContextPreview>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ForegroundContextPreview {
    pub foreground_process: String,
    pub window_title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub selected_ui_text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub screenshot_ref: Option<String>,
    pub collected_at: String,
    pub consent_id: String,
    pub excluded_fields: Vec<String>,
    pub expires_at: String,
    #[serde(default)]
    pub simulated: bool,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
#[allow(dead_code)] // Reserved for the explicit UIA and screenshot consent flows.
pub enum ContextConsentScope {
    ForegroundMetadata,
    UiAutomationText,
    Screenshot,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextConsentRecord {
    pub consent_id: String,
    pub scope: ContextConsentScope,
    pub collected_at: String,
    pub expires_at: String,
    pub one_shot: bool,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeStatus {
    pub mode: RuntimeMode,
    pub connected: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model_label: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum RuntimeMode {
    Codex,
    Openai,
    Compatible,
    Mock,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ModelResponse {
    pub schema_version: u8,
    pub bubble_text: String,
    pub detail_text: Option<String>,
    pub emotion: String,
    pub animation_hint: String,
    pub follow_ups: Vec<String>,
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::ModelResponse;

    #[test]
    fn model_response_serializes_absent_detail_as_explicit_null() {
        let response = ModelResponse {
            schema_version: 1,
            bubble_text: "连接成功".to_owned(),
            detail_text: None,
            emotion: "calm".to_owned(),
            animation_hint: "idle".to_owned(),
            follow_ups: Vec::new(),
        };

        assert_eq!(
            serde_json::to_value(response).unwrap(),
            json!({
                "schemaVersion": 1,
                "bubbleText": "连接成功",
                "detailText": null,
                "emotion": "calm",
                "animationHint": "idle",
                "followUps": []
            })
        );
    }
}
