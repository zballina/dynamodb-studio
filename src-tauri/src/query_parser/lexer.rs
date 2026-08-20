use crate::domain::error::AppError;

#[derive(Debug, Clone, PartialEq)]
pub enum TokenKind {
    Identifier(String),
    PlaceholderValue(String), // :val
    PlaceholderName(String),  // #attr
    StringLiteral(String),    // 'foo' or "foo"
    NumberLiteral(String),    // 123, -45.67
    BooleanLiteral(bool),     // true, false
    NullLiteral,              // null
    // Keywords
    And,
    Or,
    Not,
    Between,
    In,
    // Operators
    Eq,      // =
    Neq,     // <> or !=
    Lt,      // <
    Lte,     // <=
    Gt,      // >
    Gte,     // >=
    Plus,    // +
    Minus,   // -
    // Symbols
    LParen,   // (
    RParen,   // )
    LBracket, // [
    RBracket, // ]
    Dot,      // .
    Comma,    // ,
    Eof,
}

#[derive(Debug, Clone)]
pub struct Token {
    pub kind: TokenKind,
    pub line: usize,
    pub col: usize,
    pub lexeme: String,
}

pub struct Lexer {
    chars: Vec<char>,
    pos: usize,
    line: usize,
    col: usize,
}

impl Lexer {
    pub fn new(input: &str) -> Self {
        Self {
            chars: input.chars().collect(),
            pos: 0,
            line: 1,
            col: 1,
        }
    }

    fn peek(&self) -> Option<char> {
        if self.pos < self.chars.len() {
            Some(self.chars[self.pos])
        } else {
            None
        }
    }

    fn peek_next(&self) -> Option<char> {
        if self.pos + 1 < self.chars.len() {
            Some(self.chars[self.pos + 1])
        } else {
            None
        }
    }

    fn advance(&mut self) -> Option<char> {
        if let Some(ch) = self.peek() {
            self.pos += 1;
            if ch == '\n' {
                self.line += 1;
                self.col = 1;
            } else {
                self.col += 1;
            }
            Some(ch)
        } else {
            None
        }
    }

    fn skip_whitespace(&mut self) {
        while let Some(ch) = self.peek() {
            if ch.is_whitespace() {
                self.advance();
            } else {
                break;
            }
        }
    }

    pub fn next_token(&mut self) -> Result<Token, AppError> {
        self.skip_whitespace();

        let start_line = self.line;
        let start_col = self.col;

        let ch = match self.peek() {
            Some(c) => c,
            None => {
                return Ok(Token {
                    kind: TokenKind::Eof,
                    line: self.line,
                    col: self.col,
                    lexeme: "".to_string(),
                });
            }
        };

        // Expression Attribute Value Placeholder :val
        if ch == ':' {
            self.advance();
            let mut name = String::new();
            while let Some(c) = self.peek() {
                if c.is_alphanumeric() || c == '_' || c == '-' {
                    name.push(c);
                    self.advance();
                } else {
                    break;
                }
            }
            return Ok(Token {
                kind: TokenKind::PlaceholderValue(format!(":{}", name)),
                line: start_line,
                col: start_col,
                lexeme: format!(":{}", name),
            });
        }

        // Expression Attribute Name Placeholder #attr
        if ch == '#' {
            self.advance();
            let mut name = String::new();
            while let Some(c) = self.peek() {
                if c.is_alphanumeric() || c == '_' || c == '-' {
                    name.push(c);
                    self.advance();
                } else {
                    break;
                }
            }
            return Ok(Token {
                kind: TokenKind::PlaceholderName(format!("#{}", name)),
                line: start_line,
                col: start_col,
                lexeme: format!("#{}", name),
            });
        }

        // Strings '...' or "..."
        if ch == '\'' || ch == '"' {
            let quote = ch;
            self.advance();
            let mut s = String::new();
            let mut closed = false;
            while let Some(c) = self.advance() {
                if c == quote {
                    closed = true;
                    break;
                } else if c == '\\' {
                    if let Some(next) = self.advance() {
                        s.push(next);
                    }
                } else {
                    s.push(c);
                }
            }
            if !closed {
                return Err(AppError::ParserError {
                    message: "Unterminated string literal".to_string(),
                    line: start_line,
                    col: start_col,
                });
            }
            return Ok(Token {
                kind: TokenKind::StringLiteral(s.clone()),
                line: start_line,
                col: start_col,
                lexeme: s,
            });
        }

        // Numbers (or negative numbers if followed by digits)
        if ch.is_ascii_digit() || (ch == '-' && self.peek_next().map(|c| c.is_ascii_digit()).unwrap_or(false)) {
            let mut num_str = String::new();
            if ch == '-' {
                num_str.push('-');
                self.advance();
            }
            while let Some(c) = self.peek() {
                if c.is_ascii_digit() || c == '.' {
                    num_str.push(c);
                    self.advance();
                } else {
                    break;
                }
            }
            return Ok(Token {
                kind: TokenKind::NumberLiteral(num_str.clone()),
                line: start_line,
                col: start_col,
                lexeme: num_str,
            });
        }

        // Identifiers and Keywords
        if ch.is_alphabetic() || ch == '_' {
            let mut ident = String::new();
            while let Some(c) = self.peek() {
                if c.is_alphanumeric() || c == '_' {
                    ident.push(c);
                    self.advance();
                } else {
                    break;
                }
            }

            let lower = ident.to_lowercase();
            let kind = match lower.as_str() {
                "and" => TokenKind::And,
                "or" => TokenKind::Or,
                "not" => TokenKind::Not,
                "between" => TokenKind::Between,
                "in" => TokenKind::In,
                "true" => TokenKind::BooleanLiteral(true),
                "false" => TokenKind::BooleanLiteral(false),
                "null" => TokenKind::NullLiteral,
                _ => TokenKind::Identifier(ident.clone()),
            };

            return Ok(Token {
                kind,
                line: start_line,
                col: start_col,
                lexeme: ident,
            });
        }

        // Punctuation and Multi-character Operators
        self.advance();
        match ch {
            '=' => Ok(Token {
                kind: TokenKind::Eq,
                line: start_line,
                col: start_col,
                lexeme: "=".to_string(),
            }),
            '<' => {
                if let Some('>') = self.peek() {
                    self.advance();
                    Ok(Token {
                        kind: TokenKind::Neq,
                        line: start_line,
                        col: start_col,
                        lexeme: "<>".to_string(),
                    })
                } else if let Some('=') = self.peek() {
                    self.advance();
                    Ok(Token {
                        kind: TokenKind::Lte,
                        line: start_line,
                        col: start_col,
                        lexeme: "<=".to_string(),
                    })
                } else {
                    Ok(Token {
                        kind: TokenKind::Lt,
                        line: start_line,
                        col: start_col,
                        lexeme: "<".to_string(),
                    })
                }
            }
            '>' => {
                if let Some('=') = self.peek() {
                    self.advance();
                    Ok(Token {
                        kind: TokenKind::Gte,
                        line: start_line,
                        col: start_col,
                        lexeme: ">=".to_string(),
                    })
                } else {
                    Ok(Token {
                        kind: TokenKind::Gt,
                        line: start_line,
                        col: start_col,
                        lexeme: ">".to_string(),
                    })
                }
            }
            '!' => {
                if let Some('=') = self.peek() {
                    self.advance();
                    Ok(Token {
                        kind: TokenKind::Neq,
                        line: start_line,
                        col: start_col,
                        lexeme: "!=".to_string(),
                    })
                } else {
                    Err(AppError::ParserError {
                        message: format!("Unexpected character '!' at line {}, col {}", start_line, start_col),
                        line: start_line,
                        col: start_col,
                    })
                }
            }
            '(' => Ok(Token {
                kind: TokenKind::LParen,
                line: start_line,
                col: start_col,
                lexeme: "(".to_string(),
            }),
            ')' => Ok(Token {
                kind: TokenKind::RParen,
                line: start_line,
                col: start_col,
                lexeme: ")".to_string(),
            }),
            '[' => Ok(Token {
                kind: TokenKind::LBracket,
                line: start_line,
                col: start_col,
                lexeme: "[".to_string(),
            }),
            ']' => Ok(Token {
                kind: TokenKind::RBracket,
                line: start_line,
                col: start_col,
                lexeme: "]".to_string(),
            }),
            '.' => Ok(Token {
                kind: TokenKind::Dot,
                line: start_line,
                col: start_col,
                lexeme: ".".to_string(),
            }),
            ',' => Ok(Token {
                kind: TokenKind::Comma,
                line: start_line,
                col: start_col,
                lexeme: ",".to_string(),
            }),
            '+' => Ok(Token {
                kind: TokenKind::Plus,
                line: start_line,
                col: start_col,
                lexeme: "+".to_string(),
            }),
            '-' => Ok(Token {
                kind: TokenKind::Minus,
                line: start_line,
                col: start_col,
                lexeme: "-".to_string(),
            }),
            _ => Err(AppError::ParserError {
                message: format!("Unexpected character '{}' at line {}, col {}", ch, start_line, start_col),
                line: start_line,
                col: start_col,
            }),
        }
    }

    pub fn tokenize_all(&mut self) -> Result<Vec<Token>, AppError> {
        let mut tokens = Vec::new();
        loop {
            let tok = self.next_token()?;
            if tok.kind == TokenKind::Eof {
                tokens.push(tok);
                break;
            }
            tokens.push(tok);
        }
        Ok(tokens)
    }
}
