use crate::domain::connection::AwsProfileInfo;
use crate::domain::error::AppError;
use std::fs::File;
use std::io::{BufRead, BufReader};
use std::path::PathBuf;

pub struct ProfileScanner;

impl ProfileScanner {
    pub fn get_aws_dir() -> Option<PathBuf> {
        dirs_home().map(|h| h.join(".aws"))
    }

    pub fn list_profiles() -> Result<Vec<AwsProfileInfo>, AppError> {
        let mut profiles_map = std::collections::HashMap::new();

        if let Some(aws_dir) = Self::get_aws_dir() {
            let config_path = aws_dir.join("config");
            let creds_path = aws_dir.join("credentials");

            // Scan config file
            if config_path.exists() {
                if let Ok(file) = File::open(&config_path) {
                    let reader = BufReader::new(file);
                    let mut current_profile = String::new();

                    for line in reader.lines().flatten() {
                        let trimmed = line.trim();
                        if trimmed.starts_with('[') && trimmed.ends_with(']') {
                            let header = &trimmed[1..trimmed.len() - 1];
                            current_profile = if let Some(stripped) = header.strip_prefix("profile ") {
                                stripped.trim().to_string()
                            } else {
                                header.trim().to_string()
                            };
                            profiles_map.entry(current_profile.clone()).or_insert_with(|| AwsProfileInfo {
                                name: current_profile.clone(),
                                region: None,
                                is_sso: false,
                                sso_start_url: None,
                                sso_account_id: None,
                                sso_role_name: None,
                                has_credentials: false,
                            });
                        } else if !current_profile.is_empty() {
                            if let Some(entry) = profiles_map.get_mut(&current_profile) {
                                if let Some((k, v)) = parse_ini_line(trimmed) {
                                    match k.to_lowercase().as_str() {
                                        "region" => entry.region = Some(v.to_string()),
                                        "sso_start_url" => {
                                            entry.is_sso = true;
                                            entry.sso_start_url = Some(v.to_string());
                                        }
                                        "sso_account_id" => entry.sso_account_id = Some(v.to_string()),
                                        "sso_role_name" => entry.sso_role_name = Some(v.to_string()),
                                        "sso_session" => entry.is_sso = true,
                                        _ => {}
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Scan credentials file
            if creds_path.exists() {
                if let Ok(file) = File::open(&creds_path) {
                    let reader = BufReader::new(file);
                    let mut current_profile = String::new();

                    for line in reader.lines().flatten() {
                        let trimmed = line.trim();
                        if trimmed.starts_with('[') && trimmed.ends_with(']') {
                            let header = &trimmed[1..trimmed.len() - 1];
                            current_profile = header.trim().to_string();
                            let entry = profiles_map.entry(current_profile.clone()).or_insert_with(|| AwsProfileInfo {
                                name: current_profile.clone(),
                                region: None,
                                is_sso: false,
                                sso_start_url: None,
                                sso_account_id: None,
                                sso_role_name: None,
                                has_credentials: false,
                            });
                            entry.has_credentials = true;
                        } else if !current_profile.is_empty() {
                            if let Some(entry) = profiles_map.get_mut(&current_profile) {
                                if let Some((k, _)) = parse_ini_line(trimmed) {
                                    if k.to_lowercase().contains("access_key_id") {
                                        entry.has_credentials = true;
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // If default is not present but environment has AWS_DEFAULT_REGION, add default
        if profiles_map.is_empty() {
            profiles_map.insert("default".to_string(), AwsProfileInfo {
                name: "default".to_string(),
                region: std::env::var("AWS_DEFAULT_REGION").ok().or_else(|| std::env::var("AWS_REGION").ok()),
                is_sso: false,
                sso_start_url: None,
                sso_account_id: None,
                sso_role_name: None,
                has_credentials: false,
            });
        }

        let mut res: Vec<AwsProfileInfo> = profiles_map.into_values().collect();
        res.sort_by(|a, b| {
            if a.name == "default" {
                std::cmp::Ordering::Less
            } else if b.name == "default" {
                std::cmp::Ordering::Greater
            } else {
                a.name.cmp(&b.name)
            }
        });

        Ok(res)
    }
}

fn dirs_home() -> Option<PathBuf> {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)
}

fn parse_ini_line(line: &str) -> Option<(&str, &str)> {
    if line.starts_with('#') || line.starts_with(';') {
        return None;
    }
    let parts: Vec<&str> = line.splitn(2, '=').collect();
    if parts.len() == 2 {
        Some((parts[0].trim(), parts[1].trim()))
    } else {
        None
    }
}
