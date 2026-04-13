/* Global type declarations for Skyline Tours mobile app */

/* Node-style process.env (Expo injects EXPO_PUBLIC_* at build time) */
declare namespace NodeJS {
  interface ProcessEnv {
    EXPO_PUBLIC_API_URL?: string;
    EXPO_PUBLIC_WS_URL?: string;
  }
}

declare let process: {
  env: NodeJS.ProcessEnv;
};

/* Optional: when using NativeWind v2, add: /// <reference types="nativewind/types" /> */
