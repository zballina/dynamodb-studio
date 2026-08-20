use crate::models::dynamodb_value::DynamoValue;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum ComparisonOp {
    Eq,  // =
    Neq, // <>
    Lt,  // <
    Lte, // <=
    Gt,  // >
    Gte, // >=
}

impl ComparisonOp {
    pub fn as_str(&self) -> &'static str {
        match self {
            ComparisonOp::Eq => "=",
            ComparisonOp::Neq => "<>",
            ComparisonOp::Lt => "<",
            ComparisonOp::Lte => "<=",
            ComparisonOp::Gt => ">",
            ComparisonOp::Gte => ">=",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum PathSegment {
    Attribute(String),
    Index(usize),
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum Expr {
    And(Box<Expr>, Box<Expr>),
    Or(Box<Expr>, Box<Expr>),
    Not(Box<Expr>),
    Comparison {
        left: Box<Expr>,
        op: ComparisonOp,
        right: Box<Expr>,
    },
    Between {
        expr: Box<Expr>,
        low: Box<Expr>,
        high: Box<Expr>,
    },
    In {
        expr: Box<Expr>,
        list: Vec<Expr>,
    },
    FunctionCall {
        name: String,
        args: Vec<Expr>,
    },
    AttributePath(Vec<PathSegment>),
    PlaceholderValue(String), // :val
    PlaceholderName(String),  // #attr
    Literal(DynamoValue),
}

impl Expr {
    /// Format the AST back into a DynamoDB expression string
    pub fn to_expression_string(&self) -> String {
        match self {
            Expr::And(left, right) => {
                format!("({} AND {})", left.to_expression_string(), right.to_expression_string())
            }
            Expr::Or(left, right) => {
                format!("({} OR {})", left.to_expression_string(), right.to_expression_string())
            }
            Expr::Not(inner) => {
                format!("(NOT {})", inner.to_expression_string())
            }
            Expr::Comparison { left, op, right } => {
                format!("{} {} {}", left.to_expression_string(), op.as_str(), right.to_expression_string())
            }
            Expr::Between { expr, low, high } => {
                format!("{} BETWEEN {} AND {}", expr.to_expression_string(), low.to_expression_string(), high.to_expression_string())
            }
            Expr::In { expr, list } => {
                let items: Vec<String> = list.iter().map(|e| e.to_expression_string()).collect();
                format!("{} IN ({})", expr.to_expression_string(), items.join(", "))
            }
            Expr::FunctionCall { name, args } => {
                let formatted_args: Vec<String> = args.iter().map(|a| a.to_expression_string()).collect();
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
                            res.push_str(attr);
                        }
                        PathSegment::Index(idx) => {
                            res.push_str(&format!("[{}]", idx));
                        }
                    }
                }
                res
            }
            Expr::PlaceholderValue(v) => v.clone(),
            Expr::PlaceholderName(n) => n.clone(),
            Expr::Literal(val) => match val {
                DynamoValue::S(s) => format!("'{}'", s),
                DynamoValue::N(n) => n.clone(),
                DynamoValue::Bool(b) => b.to_string(),
                DynamoValue::Null => "null".to_string(),
                _ => "null".to_string(),
            },
        }
    }
}
