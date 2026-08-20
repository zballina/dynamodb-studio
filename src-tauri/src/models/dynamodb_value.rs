use aws_sdk_dynamodb::primitives::Blob;
use aws_sdk_dynamodb::types::AttributeValue;
use base64::Engine;
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use std::collections::HashMap;

#[derive(Debug, Clone, PartialEq)]
pub enum DynamoValue {
    S(String),
    N(String),
    B(String), // Base64 encoded string
    Bool(bool),
    Null,
    Map(HashMap<String, DynamoValue>),
    List(Vec<DynamoValue>),
    StringSet(Vec<String>),
    NumberSet(Vec<String>),
    BinarySet(Vec<String>), // Base64 encoded strings
}

impl DynamoValue {
    /// Convert AWS SDK AttributeValue into our lossless DynamoValue
    pub fn from_attribute_value(av: &AttributeValue) -> Self {
        match av {
            AttributeValue::S(s) => DynamoValue::S(s.clone()),
            AttributeValue::N(n) => DynamoValue::N(n.clone()),
            AttributeValue::B(b) => {
                let encoded = base64::engine::general_purpose::STANDARD.encode(b.as_ref());
                DynamoValue::B(encoded)
            }
            AttributeValue::Bool(b) => DynamoValue::Bool(*b),
            AttributeValue::Null(_) => DynamoValue::Null,
            AttributeValue::M(map) => {
                let mut res = HashMap::new();
                for (k, v) in map {
                    res.insert(k.clone(), DynamoValue::from_attribute_value(v));
                }
                DynamoValue::Map(res)
            }
            AttributeValue::L(list) => {
                let res = list.iter().map(DynamoValue::from_attribute_value).collect();
                DynamoValue::List(res)
            }
            AttributeValue::Ss(ss) => DynamoValue::StringSet(ss.clone()),
            AttributeValue::Ns(ns) => DynamoValue::NumberSet(ns.clone()),
            AttributeValue::Bs(bs) => {
                let res = bs
                    .iter()
                    .map(|b| base64::engine::general_purpose::STANDARD.encode(b.as_ref()))
                    .collect();
                DynamoValue::BinarySet(res)
            }
            _ => DynamoValue::Null,
        }
    }

    /// Convert our lossless DynamoValue into AWS SDK AttributeValue
    pub fn to_attribute_value(&self) -> AttributeValue {
        match self {
            DynamoValue::S(s) => AttributeValue::S(s.clone()),
            DynamoValue::N(n) => AttributeValue::N(n.clone()),
            DynamoValue::B(b_base64) => {
                let bytes = base64::engine::general_purpose::STANDARD
                    .decode(b_base64)
                    .unwrap_or_default();
                AttributeValue::B(Blob::new(bytes))
            }
            DynamoValue::Bool(b) => AttributeValue::Bool(*b),
            DynamoValue::Null => AttributeValue::Null(true),
            DynamoValue::Map(map) => {
                let mut res = HashMap::new();
                for (k, v) in map {
                    res.insert(k.clone(), v.to_attribute_value());
                }
                AttributeValue::M(res)
            }
            DynamoValue::List(list) => {
                let res = list.iter().map(|v| v.to_attribute_value()).collect();
                AttributeValue::L(res)
            }
            DynamoValue::StringSet(ss) => AttributeValue::Ss(ss.clone()),
            DynamoValue::NumberSet(ns) => AttributeValue::Ns(ns.clone()),
            DynamoValue::BinarySet(bs) => {
                let res = bs
                    .iter()
                    .map(|b_base64| {
                        let bytes = base64::engine::general_purpose::STANDARD
                            .decode(b_base64)
                            .unwrap_or_default();
                        Blob::new(bytes)
                    })
                    .collect();
                AttributeValue::Bs(res)
            }
        }
    }

    /// Convert from standard JSON Value or DynamoDB typed JSON Value
    pub fn from_json_value(val: &serde_json::Value) -> Self {
        match val {
            serde_json::Value::Null => DynamoValue::Null,
            serde_json::Value::Bool(b) => DynamoValue::Bool(*b),
            serde_json::Value::Number(n) => DynamoValue::N(n.to_string()),
            serde_json::Value::String(s) => DynamoValue::S(s.clone()),
            serde_json::Value::Array(arr) => {
                DynamoValue::List(arr.iter().map(DynamoValue::from_json_value).collect())
            }
            serde_json::Value::Object(map) => {
                // Check if this is DynamoDB Typed JSON e.g. {"S": "text"} or {"N": "123"}
                if map.len() == 1 {
                    if let Some(v) = map.get("S").and_then(|s| s.as_str()) {
                        return DynamoValue::S(v.to_string());
                    }
                    if let Some(v) = map.get("N").and_then(|n| {
                        if n.is_string() {
                            n.as_str().map(|s| s.to_string())
                        } else {
                            Some(n.to_string())
                        }
                    }) {
                        return DynamoValue::N(v);
                    }
                    if let Some(v) = map.get("B").and_then(|s| s.as_str()) {
                        return DynamoValue::B(v.to_string());
                    }
                    if let Some(v) = map.get("BOOL").and_then(|b| b.as_bool()) {
                        return DynamoValue::Bool(v);
                    }
                    if map.get("NULL").is_some() {
                        return DynamoValue::Null;
                    }
                    if let Some(v) = map.get("M").and_then(|m| m.as_object()) {
                        let mut res = HashMap::new();
                        for (k, val) in v {
                            res.insert(k.clone(), DynamoValue::from_json_value(val));
                        }
                        return DynamoValue::Map(res);
                    }
                    if let Some(v) = map.get("L").and_then(|l| l.as_array()) {
                        return DynamoValue::List(
                            v.iter().map(DynamoValue::from_json_value).collect(),
                        );
                    }
                    if let Some(v) = map.get("SS").and_then(|ss| ss.as_array()) {
                        let strs: Vec<String> = v
                            .iter()
                            .filter_map(|item| item.as_str().map(String::from))
                            .collect();
                        return DynamoValue::StringSet(strs);
                    }
                    if let Some(v) = map.get("NS").and_then(|ns_arr| ns_arr.as_array()) {
                        let nums: Vec<String> = v
                            .iter()
                            .map(|item| {
                                if let Some(s) = item.as_str() {
                                    s.to_string()
                                } else {
                                    item.to_string()
                                }
                            })
                            .collect();
                        return DynamoValue::NumberSet(nums);
                    }
                    if let Some(v) = map.get("BS").and_then(|bs| bs.as_array()) {
                        let b64s: Vec<String> = v
                            .iter()
                            .filter_map(|item| item.as_str().map(String::from))
                            .collect();
                        return DynamoValue::BinarySet(b64s);
                    }
                }

                // Standard JSON Map
                let mut res = HashMap::new();
                for (k, v) in map {
                    res.insert(k.clone(), DynamoValue::from_json_value(v));
                }
                DynamoValue::Map(res)
            }
        }
    }

    /// Convert to Lossless DynamoDB Typed JSON format
    pub fn to_dynamodb_json(&self) -> serde_json::Value {
        match self {
            DynamoValue::S(s) => serde_json::json!({ "S": s }),
            DynamoValue::N(n) => serde_json::json!({ "N": n }),
            DynamoValue::B(b) => serde_json::json!({ "B": b }),
            DynamoValue::Bool(b) => serde_json::json!({ "BOOL": b }),
            DynamoValue::Null => serde_json::json!({ "NULL": true }),
            DynamoValue::Map(map) => {
                let mut m = serde_json::Map::new();
                for (k, v) in map {
                    m.insert(k.clone(), v.to_dynamodb_json());
                }
                serde_json::json!({ "M": m })
            }
            DynamoValue::List(list) => {
                let l: Vec<serde_json::Value> =
                    list.iter().map(|v| v.to_dynamodb_json()).collect();
                serde_json::json!({ "L": l })
            }
            DynamoValue::StringSet(ss) => serde_json::json!({ "SS": ss }),
            DynamoValue::NumberSet(ns) => serde_json::json!({ "NS": ns }),
            DynamoValue::BinarySet(bs) => serde_json::json!({ "BS": bs }),
        }
    }

    /// Convert to plain JSON representation for UI display
    pub fn to_plain_json(&self) -> serde_json::Value {
        match self {
            DynamoValue::S(s) => serde_json::Value::String(s.clone()),
            DynamoValue::N(n) => {
                if let Ok(num) = n.parse::<serde_json::Number>() {
                    serde_json::Value::Number(num)
                } else {
                    serde_json::Value::String(n.clone())
                }
            }
            DynamoValue::B(b) => serde_json::Value::String(b.clone()),
            DynamoValue::Bool(b) => serde_json::Value::Bool(*b),
            DynamoValue::Null => serde_json::Value::Null,
            DynamoValue::Map(map) => {
                let mut m = serde_json::Map::new();
                for (k, v) in map {
                    m.insert(k.clone(), v.to_plain_json());
                }
                serde_json::Value::Object(m)
            }
            DynamoValue::List(list) => {
                let l: Vec<serde_json::Value> = list.iter().map(|v| v.to_plain_json()).collect();
                serde_json::Value::Array(l)
            }
            DynamoValue::StringSet(ss) => {
                let arr = ss.iter().map(|s| serde_json::Value::String(s.clone())).collect();
                serde_json::Value::Array(arr)
            }
            DynamoValue::NumberSet(ns) => {
                let arr = ns
                    .iter()
                    .map(|n| {
                        if let Ok(num) = n.parse::<serde_json::Number>() {
                            serde_json::Value::Number(num)
                        } else {
                            serde_json::Value::String(n.clone())
                        }
                    })
                    .collect();
                serde_json::Value::Array(arr)
            }
            DynamoValue::BinarySet(bs) => {
                let arr = bs.iter().map(|b| serde_json::Value::String(b.clone())).collect();
                serde_json::Value::Array(arr)
            }
        }
    }
}

// Custom Serde Serialization for DynamoValue: transmits typed representation to frontend
#[derive(Serialize, Deserialize)]
#[serde(tag = "t", content = "v")]
enum DynamoValueWire {
    S(String),
    N(String),
    B(String),
    BOOL(bool),
    NULL,
    M(HashMap<String, DynamoValueWire>),
    L(Vec<DynamoValueWire>),
    SS(Vec<String>),
    NS(Vec<String>),
    BS(Vec<String>),
}

impl From<&DynamoValue> for DynamoValueWire {
    fn from(v: &DynamoValue) -> Self {
        match v {
            DynamoValue::S(s) => DynamoValueWire::S(s.clone()),
            DynamoValue::N(n) => DynamoValueWire::N(n.clone()),
            DynamoValue::B(b) => DynamoValueWire::B(b.clone()),
            DynamoValue::Bool(b) => DynamoValueWire::BOOL(*b),
            DynamoValue::Null => DynamoValueWire::NULL,
            DynamoValue::Map(map) => {
                let mut res = HashMap::new();
                for (k, val) in map {
                    res.insert(k.clone(), DynamoValueWire::from(val));
                }
                DynamoValueWire::M(res)
            }
            DynamoValue::List(list) => {
                DynamoValueWire::L(list.iter().map(DynamoValueWire::from).collect())
            }
            DynamoValue::StringSet(ss) => DynamoValueWire::SS(ss.clone()),
            DynamoValue::NumberSet(ns) => DynamoValueWire::NS(ns.clone()),
            DynamoValue::BinarySet(bs) => DynamoValueWire::BS(bs.clone()),
        }
    }
}

impl From<DynamoValueWire> for DynamoValue {
    fn from(w: DynamoValueWire) -> Self {
        match w {
            DynamoValueWire::S(s) => DynamoValue::S(s),
            DynamoValueWire::N(n) => DynamoValue::N(n),
            DynamoValueWire::B(b) => DynamoValue::B(b),
            DynamoValueWire::BOOL(b) => DynamoValue::Bool(b),
            DynamoValueWire::NULL => DynamoValue::Null,
            DynamoValueWire::M(map) => {
                let mut res = HashMap::new();
                for (k, val) in map {
                    res.insert(k, DynamoValue::from(val));
                }
                DynamoValue::Map(res)
            }
            DynamoValueWire::L(list) => {
                DynamoValue::List(list.into_iter().map(DynamoValue::from).collect())
            }
            DynamoValueWire::SS(ss) => DynamoValue::StringSet(ss),
            DynamoValueWire::NS(ns) => DynamoValue::NumberSet(ns),
            DynamoValueWire::BS(bs) => DynamoValue::BinarySet(bs),
        }
    }
}

impl Serialize for DynamoValue {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        let wire = DynamoValueWire::from(self);
        wire.serialize(serializer)
    }
}

impl<'de> Deserialize<'de> for DynamoValue {
    fn deserialize<D>(deserializer: D) -> Result<Self, D::Error>
    where
        D: Deserializer<'de>,
    {
        let wire = DynamoValueWire::deserialize(deserializer)?;
        Ok(DynamoValue::from(wire))
    }
}
