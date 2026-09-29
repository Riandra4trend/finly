/// <reference types="expo/types" />

declare namespace NodeJS {
  interface ProcessEnv {
    /** Finly API origin, default http://localhost:4000. */
    EXPO_PUBLIC_API_URL?: string;
    /** Sign in with Google (identity stream): OAuth client IDs per platform; the button hides when unset. */
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?: string;
    EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?: string;
    EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID?: string;
  }
}
