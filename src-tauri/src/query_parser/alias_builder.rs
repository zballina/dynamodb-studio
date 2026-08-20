use super::ast::{Expr, PathSegment};
use crate::models::dynamodb_value::DynamoValue;
use std::collections::HashMap;

pub struct AliasBuilder {
    attribute_names: HashMap<String, String>, // "#n0" -> "real_attribute"
    attribute_values: HashMap<String, DynamoValue>, // ":v0" -> DynamoValue
    name_counter: usize,
    val_counter: usize,
    name_lookup: HashMap<String, String>, // "real_attribute" -> "#n0"
}

impl AliasBuilder {
    pub fn new() -> Self {
        Self {
            attribute_names: HashMap::new(),
            attribute_values: HashMap::new(),
            name_counter: 0,
            val_counter: 0,
            name_lookup: HashMap::new(),
        }
    }

    pub fn get_or_create_name_alias(&mut self, attr: &str) -> String {
        if let Some(alias) = self.name_lookup.get(attr) {
            alias.clone()
        } else {
            let alias = format!("#n{}", self.name_counter);
            self.name_counter += 1;
            self.attribute_names.insert(alias.clone(), attr.to_string());
            self.name_lookup.insert(attr.to_string(), alias.clone());
            alias
        }
    }

    pub fn create_value_alias(&mut self, val: DynamoValue) -> String {
        let alias = format!(":v{}", self.val_counter);
        self.val_counter += 1;
        self.attribute_values.insert(alias.clone(), val);
        alias
    }

    /// Add an existing placeholder value
    pub fn add_placeholder_value(&mut self, placeholder: String, val: DynamoValue) {
        self.attribute_values.insert(placeholder, val);
    }

    /// Recursively transforms an Expr into a DynamoDB expression string using aliases
    pub fn build_aliased_expression(&mut self, expr: &Expr) -> String {
        match expr {
            Expr::And(left, right) => {
                let l = self.build_aliased_expression(left);
                let r = self.build_aliased_expression(right);
                format!("({} AND {})", l, r)
            }
            Expr::Or(left, right) => {
                let l = self.build_aliased_expression(left);
                let r = self.build_aliased_expression(right);
                format!("({} OR {})", l, r)
            }
            Expr::Not(inner) => {
                let s = self.build_aliased_expression(inner);
                format!("(NOT {})", s)
            }
            Expr::Comparison { left, op, right } => {
                let l = self.build_aliased_expression(left);
                let r = self.build_aliased_expression(right);
                format!("{} {} {}", l, op.as_str(), r)
            }
            Expr::Between { expr, low, high } => {
                let e = self.build_aliased_expression(expr);
                let l = self.build_aliased_expression(low);
                let h = self.build_aliased_expression(high);
                format!("{} BETWEEN {} AND {}", e, l, h)
            }
            Expr::In { expr, list } => {
                let e = self.build_aliased_expression(expr);
                let items: Vec<String> = list.iter().map(|item| self.build_aliased_expression(item)).collect();
                format!("{} IN ({})", e, items.join(", "))
            }
            Expr::FunctionCall { name, args } => {
                let formatted_args: Vec<String> = args.iter().map(|a| self.build_aliased_expression(a)).collect();
                format!("{}({})", name, formatted_args.join(", "))
            }
            Expr::AttributePath(segments) => {
                let mut res = String::new();
                for (i, seg) in segments.iter().enumerate() {
                    match seg {
                        PathSegment::Attribute(attr) => {
                            if i > 0 {
                                res.push('.');
                            }
                            let alias = self.get_or_create_name_alias(attr);
                            res.push_str(&alias);
                        }
                        PathSegment::Index(idx) => {
                            res.push_str(&format!("[{}]", idx));
                        }
                    }
                }
                res
            }
            Expr::PlaceholderName(n) => n.clone(),
            Expr::PlaceholderValue(v) => v.clone(),
            Expr::Literal(val) => {
                self.create_value_alias(val.clone())
            }
        }
    }

    pub fn into_parts(self) -> (HashMap<String, String>, HashMap<String, DynamoValue>) {
        (self.attribute_names, self.attribute_values)
    }
}
