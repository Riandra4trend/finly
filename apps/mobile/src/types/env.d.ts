/// <reference types="expo/types" />

declare namespace NodeJS {
  interface ProcessEnv {
    /** Finly API origin. Development defaults to http://localhost:4000; release builds need an https URL (see src/config.ts). */
    EXPO_PUBLIC_API_URL?: string;
    /** debug, info, warn or error. Defaults to debug in development and info in release builds. */
    EXPO_PUBLIC_LOG_LEVEL?: string;
    /** Sign in with Google (identity stream): OAuth client IDs per platform; the button hides when unset. */
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?: string;
    EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?: string;
    EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID?: string;
  }
}
