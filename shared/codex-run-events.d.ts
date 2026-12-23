export declare const USER_STOPPED_CODEX_RUN_MESSAGE: string
export declare const RELOADED_CODEX_RUN_INTERRUPTED_MESSAGE: string
export declare const CHATGPT_USAGE_LIMIT_MESSAGE: string
export declare function isUserStoppedCodexRunMessage(message: string): boolean
export declare function isChatGptUsageLimitTurnError(turnError: unknown): boolean
