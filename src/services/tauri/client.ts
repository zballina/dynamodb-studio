import { invoke } from "@tauri-apps/api/core";

export async function safeInvoke<T>(cmd: string, args?: Record<string, any>): Promise<T> {
  try {
    return await invoke<T>(cmd, args);
  } catch (error: any) {
    if (typeof error === "object" && error !== null && "type" in error) {
      const errObj = error as { type: string; payload: any };
      const message = errObj.payload?.message || JSON.stringify(errObj.payload);
      throw new Error(`[${errObj.type}] ${message}`);
    }
    throw new Error(typeof error === "string" ? error : JSON.stringify(error));
  }
}
