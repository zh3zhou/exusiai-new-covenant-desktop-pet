use serde::Serialize;
use serde_json::Value;

pub const DOMAIN_EVENT_NAME: &str = "apulupie://domain-event";
pub const TRAY_EVENT_NAME: &str = "apulupie://tray-action";

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "type")]
pub enum DomainEvent {
    #[serde(rename = "codex.turn.started")]
    TurnStarted,
    #[serde(rename = "codex.turn.completed")]
    TurnCompleted { status: TurnCompletionStatus },
    #[serde(rename = "codex.item.started")]
    ItemStarted { kind: WorkItemKind },
    #[serde(rename = "codex.item.completed")]
    ItemCompleted { kind: WorkItemKind },
    #[serde(rename = "codex.approval.requested")]
    ApprovalRequested,
    #[serde(rename = "codex.approval.resolved")]
    ApprovalResolved,
    #[serde(rename = "codex.requestUserInput")]
    RequestUserInput,
    #[serde(rename = "system.locked")]
    SystemLocked,
    #[serde(rename = "system.unlocked")]
    SystemUnlocked,
    #[serde(rename = "system.suspend")]
    SystemSuspend,
    #[serde(rename = "system.resume")]
    SystemResume,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum TurnCompletionStatus {
    Completed,
    Failed,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum WorkItemKind {
    CommandExecution,
    FileChange,
    ToolCall,
    Review,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "action", rename_all = "kebab-case")]
pub enum TrayAction {
    SelectForm { form: &'static str },
    ToggleFormLock,
    ClickThroughChanged { enabled: bool },
    AlwaysOnTopChanged { enabled: bool },
    OpenDialogue,
}

pub fn map_notification(method: &str, params: &Value) -> Option<DomainEvent> {
    match method {
        "turn/started" => Some(DomainEvent::TurnStarted),
        "turn/completed" => {
            let status = params.pointer("/turn/status").and_then(Value::as_str)?;
            Some(DomainEvent::TurnCompleted {
                status: if status == "completed" {
                    TurnCompletionStatus::Completed
                } else {
                    TurnCompletionStatus::Failed
                },
            })
        }
        "item/started" => item_kind(params).map(|kind| DomainEvent::ItemStarted { kind }),
        "item/completed" => item_kind(params).map(|kind| DomainEvent::ItemCompleted { kind }),
        "item/commandExecution/requestApproval" | "item/fileChange/requestApproval" => {
            Some(DomainEvent::ApprovalRequested)
        }
        "item/tool/requestUserInput" | "mcpServer/elicitation/request" => {
            Some(DomainEvent::RequestUserInput)
        }
        _ => None,
    }
}

fn item_kind(params: &Value) -> Option<WorkItemKind> {
    match params.pointer("/item/type").and_then(Value::as_str)? {
        "commandExecution" => Some(WorkItemKind::CommandExecution),
        "fileChange" => Some(WorkItemKind::FileChange),
        "mcpToolCall" | "dynamicToolCall" | "collabToolCall" | "webSearch" => {
            Some(WorkItemKind::ToolCall)
        }
        "enteredReviewMode" | "exitedReviewMode" => Some(WorkItemKind::Review),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::{map_notification, DomainEvent, TrayAction, TurnCompletionStatus, WorkItemKind};

    #[test]
    fn tray_window_actions_match_the_renderer_contract() {
        assert_eq!(
            serde_json::to_value(TrayAction::OpenDialogue).unwrap(),
            json!({ "action": "open-dialogue" })
        );
        assert_eq!(
            serde_json::to_value(TrayAction::AlwaysOnTopChanged { enabled: false }).unwrap(),
            json!({ "action": "always-on-top-changed", "enabled": false })
        );
    }

    #[test]
    fn maps_turn_completion_and_failure() {
        assert_eq!(
            map_notification(
                "turn/completed",
                &json!({ "turn": { "status": "completed" } })
            ),
            Some(DomainEvent::TurnCompleted {
                status: TurnCompletionStatus::Completed
            })
        );
        assert_eq!(
            map_notification(
                "turn/completed",
                &json!({ "turn": { "status": "interrupted" } })
            ),
            Some(DomainEvent::TurnCompleted {
                status: TurnCompletionStatus::Failed
            })
        );
    }

    #[test]
    fn maps_only_whitelisted_work_items() {
        assert_eq!(
            map_notification(
                "item/started",
                &json!({ "item": { "type": "commandExecution" } })
            ),
            Some(DomainEvent::ItemStarted {
                kind: WorkItemKind::CommandExecution
            })
        );
        assert_eq!(
            map_notification(
                "item/completed",
                &json!({ "item": { "type": "agentMessage" } })
            ),
            None
        );
    }

    #[test]
    fn maps_requests_without_granting_them() {
        assert_eq!(
            map_notification("item/fileChange/requestApproval", &json!({})),
            Some(DomainEvent::ApprovalRequested)
        );
        assert_eq!(
            map_notification("item/tool/requestUserInput", &json!({})),
            Some(DomainEvent::RequestUserInput)
        );
        assert_eq!(map_notification("tool/requestUserInput", &json!({})), None);
    }
}
