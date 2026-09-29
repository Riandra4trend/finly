/// <reference types="expo/types" />

declare namespace NodeJS {
  interface ProcessEnv {
    /** Finly API origin, default http://localhost:4000. */
    EXPO_PUBLIC_API_URL?: string;
  }
}
