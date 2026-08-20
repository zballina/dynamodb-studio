use super::ast::{ComparisonOp, Expr, PathSegment};
use super::lexer::{Lexer, Token, TokenKind};
use crate::domain::error::AppError;
use crate::models::dynamodb_value::DynamoValue;

pub struct Parser {
    tokens: Vec<Token>,
    pos: usize,
}

impl Parser {
    pub fn new(tokens: Vec<Token>) -> Self {
        Self { tokens, pos: 0 }
    }

    pub fn parse_from_str(input: &str) -> Result<Expr, AppError> {
        let mut lexer = Lexer::new(input);
        let tokens = lexer.tokenize_all()?;
        let mut parser = Parser::new(tokens);
        let expr = parser.parse_expression()?;

        // Ensure we consumed everything up to EOF
        if parser.current_kind() != &TokenKind::Eof {
            let tok = parser.current_token();
            return Err(AppError::ParserError {
                message: format!("Unexpected token '{}' after expression", tok.lexeme),
                line: tok.line,
                col: tok.col,
            });
        }

        Ok(expr)
    }

    fn current_token(&self) -> &Token {
        if self.pos < self.tokens.len() {
            &self.tokens[self.pos]
        } else {
            &self.tokens[self.tokens.len() - 1]
        }
    }

    fn current_kind(&self) -> &TokenKind {
        &self.current_token().kind
    }

    fn advance(&mut self) -> &Token {
        let prev = self.pos;
        if self.pos < self.tokens.len() {
            self.pos += 1;
        }
        &self.tokens[prev]
    }

    fn match_token(&mut self, expected: &TokenKind) -> bool {
        if self.current_kind() == expected {
            self.advance();
            true
        } else {
            false
        }
    }

    pub fn parse_expression(&mut self) -> Result<Expr, AppError> {
        self.parse_or()
    }

    fn parse_or(&mut self) -> Result<Expr, AppError> {
        let mut expr = self.parse_and()?;

        while self.match_token(&TokenKind::Or) {
            let right = self.parse_and()?;
            expr = Expr::Or(Box::new(expr), Box::new(right));
        }

        Ok(expr)
    }

    fn parse_and(&mut self) -> Result<Expr, AppError> {
        let mut expr = self.parse_not()?;

        while self.match_token(&TokenKind::And) {
            let right = self.parse_not()?;
            expr = Expr::And(Box::new(expr), Box::new(right));
        }

        Ok(expr)
    }

    fn parse_not(&mut self) -> Result<Expr, AppError> {
        if self.match_token(&TokenKind::Not) {
            let expr = self.parse_not()?;
            return Ok(Expr::Not(Box::new(expr)));
        }

        self.parse_comparison()
    }

    fn parse_comparison(&mut self) -> Result<Expr, AppError> {
        let expr = self.parse_primary()?;

        match self.current_kind() {
            TokenKind::Eq => {
                self.advance();
                let right = self.parse_primary()?;
                Ok(Expr::Comparison {
                    left: Box::new(expr),
                    op: ComparisonOp::Eq,
                    right: Box::new(right),
                })
            }
            TokenKind::Neq => {
                self.advance();
                let right = self.parse_primary()?;
                Ok(Expr::Comparison {
                    left: Box::new(expr),
                    op: ComparisonOp::Neq,
                    right: Box::new(right),
                })
            }
            TokenKind::Lt => {
                self.advance();
                let right = self.parse_primary()?;
                Ok(Expr::Comparison {
                    left: Box::new(expr),
                    op: ComparisonOp::Lt,
                    right: Box::new(right),
                })
            }
            TokenKind::Lte => {
                self.advance();
                let right = self.parse_primary()?;
                Ok(Expr::Comparison {
                    left: Box::new(expr),
                    op: ComparisonOp::Lte,
                    right: Box::new(right),
                })
            }
            TokenKind::Gt => {
                self.advance();
                let right = self.parse_primary()?;
                Ok(Expr::Comparison {
                    left: Box::new(expr),
                    op: ComparisonOp::Gt,
                    right: Box::new(right),
                })
            }
            TokenKind::Gte => {
                self.advance();
                let right = self.parse_primary()?;
                Ok(Expr::Comparison {
                    left: Box::new(expr),
                    op: ComparisonOp::Gte,
                    right: Box::new(right),
                })
            }
            TokenKind::Between => {
                self.advance();
                let low = self.parse_primary()?;
                if !self.match_token(&TokenKind::And) {
                    let tok = self.current_token();
                    return Err(AppError::ParserError {
                        message: "Expected 'AND' in BETWEEN expression".to_string(),
                        line: tok.line,
                        col: tok.col,
                    });
                }
                let high = self.parse_primary()?;
                Ok(Expr::Between {
                    expr: Box::new(expr),
                    low: Box::new(low),
                    high: Box::new(high),
                })
            }
            TokenKind::In => {
                self.advance();
                if !self.match_token(&TokenKind::LParen) {
                    let tok = self.current_token();
                    return Err(AppError::ParserError {
                        message: "Expected '(' after IN keyword".to_string(),
                        line: tok.line,
                        col: tok.col,
                    });
                }
                let mut list = Vec::new();
                if self.current_kind() != &TokenKind::RParen {
                    loop {
                        list.push(self.parse_primary()?);
                        if self.match_token(&TokenKind::Comma) {
                            continue;
                        }
                        break;
                    }
                }
                if !self.match_token(&TokenKind::RParen) {
                    let tok = self.current_token();
                    return Err(AppError::ParserError {
                        message: "Expected ')' closing IN value list".to_string(),
                        line: tok.line,
                        col: tok.col,
                    });
                }
                Ok(Expr::In {
                    expr: Box::new(expr),
                    list,
                })
            }
            _ => Ok(expr),
        }
    }

    fn parse_primary(&mut self) -> Result<Expr, AppError> {
        let tok = self.current_token().clone();

        match &tok.kind {
            TokenKind::LParen => {
                self.advance();
                let expr = self.parse_expression()?;
                if !self.match_token(&TokenKind::RParen) {
                    let current = self.current_token();
                    return Err(AppError::ParserError {
                        message: "Expected ')' to close parentheses".to_string(),
                        line: current.line,
                        col: current.col,
                    });
                }
                Ok(expr)
            }
            TokenKind::PlaceholderValue(v) => {
                self.advance();
                Ok(Expr::PlaceholderValue(v.clone()))
            }
            TokenKind::PlaceholderName(n) => {
                self.advance();
                Ok(Expr::PlaceholderName(n.clone()))
            }
            TokenKind::StringLiteral(s) => {
                self.advance();
                Ok(Expr::Literal(DynamoValue::S(s.clone())))
            }
            TokenKind::NumberLiteral(n) => {
                self.advance();
                Ok(Expr::Literal(DynamoValue::N(n.clone())))
            }
            TokenKind::BooleanLiteral(b) => {
                self.advance();
                Ok(Expr::Literal(DynamoValue::Bool(*b)))
            }
            TokenKind::NullLiteral => {
                self.advance();
                Ok(Expr::Literal(DynamoValue::Null))
            }
            TokenKind::Identifier(name) => {
                self.advance();

                // Check if this is a function call: identifier(...)
                if self.match_token(&TokenKind::LParen) {
                    let mut args = Vec::new();
                    if self.current_kind() != &TokenKind::RParen {
                        loop {
                            args.push(self.parse_expression()?);
                            if self.match_token(&TokenKind::Comma) {
                                continue;
                            }
                            break;
                        }
                    }
                    if !self.match_token(&TokenKind::RParen) {
                        let current = self.current_token();
                        return Err(AppError::ParserError {
                            message: format!("Expected ')' closing function call '{}'", name),
                            line: current.line,
                            col: current.col,
                        });
                    }
                    return Ok(Expr::FunctionCall {
                        name: name.clone(),
                        args,
                    });
                }

                // Otherwise, it's an attribute path (with possible dots . or brackets [idx])
                let mut segments = vec![PathSegment::Attribute(name.clone())];
                loop {
                    if self.match_token(&TokenKind::Dot) {
                        match self.current_kind() {
                            TokenKind::Identifier(sub_name) => {
                                segments.push(PathSegment::Attribute(sub_name.clone()));
                                self.advance();
                            }
                            _ => {
                                let current = self.current_token();
                                return Err(AppError::ParserError {
                                    message: "Expected identifier after '.' in attribute path".to_string(),
                                    line: current.line,
                                    col: current.col,
                                });
                            }
                        }
                    } else if self.match_token(&TokenKind::LBracket) {
                        match self.current_kind() {
                            TokenKind::NumberLiteral(num_str) => {
                                if let Ok(idx) = num_str.parse::<usize>() {
                                    segments.push(PathSegment::Index(idx));
                                    self.advance();
                                    if !self.match_token(&TokenKind::RBracket) {
                                        let current = self.current_token();
                                        return Err(AppError::ParserError {
                                            message: "Expected ']' closing array index".to_string(),
                                            line: current.line,
                                            col: current.col,
                                        });
                                    }
                                } else {
                                    let current = self.current_token();
                                    return Err(AppError::ParserError {
                                        message: "Array index must be a non-negative integer".to_string(),
                                        line: current.line,
                                        col: current.col,
                                    });
                                }
                            }
                            _ => {
                                let current = self.current_token();
                                return Err(AppError::ParserError {
                                    message: "Expected integer index inside '[' and ']'".to_string(),
                                    line: current.line,
                                    col: current.col,
                                });
                            }
                        }
                    } else {
                        break;
                    }
                }

                Ok(Expr::AttributePath(segments))
            }
            _ => Err(AppError::ParserError {
                message: format!("Unexpected token '{}'", tok.lexeme),
                line: tok.line,
                col: tok.col,
            }),
        }
    }
}
