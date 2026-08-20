export interface AwsProfileInfo {
  name: string;
  region?: string;
  is_sso: boolean;
  sso_start_url?: string;
  sso_account_id?: string;
  sso_role_name?: string;
  has_credentials: boolean;
}

export interface CallerIdentity {
  account: string;
  arn: string;
  user_id: string;
}

export interface ConnectionStatus {
  connected: boolean;
  profile: string;
  region: string;
  identity?: CallerIdentity;
  error?: string;
}
