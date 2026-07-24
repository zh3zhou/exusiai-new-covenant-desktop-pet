use serde_json::Value;

use crate::types::ModelResponse;

const DIALOGUE_RESPONSE_SCHEMA: &str =
    include_str!("../../../../packages/contracts/schemas/dialogue-response.schema.json");

pub fn output_schema() -> Result<Value, String> {
    serde_json::from_str(DIALOGUE_RESPONSE_SCHEMA)
        .map_err(|error| format!("dialogue output schema is invalid JSON: {error}"))
}

pub fn validate_response(value: Value) -> Result<ModelResponse, String> {
    let schema = output_schema()?;
    let validator = jsonschema::validator_for(&schema)
        .map_err(|error| format!("dialogue output schema is invalid: {error}"))?;

    if !validator.is_valid(&value) {
        let reasons = validator
            .iter_errors(&value)
            .take(4)
            .map(|error| error.to_string())
            .collect::<Vec<_>>()
            .join("; ");
        return Err(format!("model output rejected by schema: {reasons}"));
    }

    serde_json::from_value(value)
        .map_err(|error| format!("validated model output could not be decoded: {error}"))
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::validate_response;

    fn valid_response() -> serde_json::Value {
        json!({
            "schemaVersion": 1,
            "bubbleText": "我在这里。",
            "detailText": null,
            "emotion": "calm",
            "animationHint": "idle",
            "followUps": []
        })
    }

    #[test]
    fn accepts_repository_schema_shape() {
        let response = validate_response(valid_response()).expect("valid response");
        assert_eq!(response.schema_version, 1);
    }

    #[test]
    fn rejects_unknown_form_mutation_field() {
        let mut value = valid_response();
        value["form"] = json!("apple-remiel");
        assert!(validate_response(value).is_err());
    }

    #[test]
    fn rejects_partial_and_oversized_responses() {
        assert!(validate_response(json!({ "schemaVersion": 1 })).is_err());

        let mut value = valid_response();
        value["bubbleText"] = json!("x".repeat(241));
        assert!(validate_response(value).is_err());
    }
}
