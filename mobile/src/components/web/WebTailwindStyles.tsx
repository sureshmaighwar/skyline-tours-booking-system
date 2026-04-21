/**
 * Injects Tailwind-like utility CSS into the document on web so className styling works.
 * Includes Stayline CSS variables, minimal reset, animations, and all utilities used in the app.
 * No global.css @tailwind import to avoid Metro/Constructable Stylesheets issues.
 */
import React, { useEffect } from "react";

import { Platform } from "react-native";

const STYLE_ID = "stayline-tailwind-fallback";

const FALLBACK_CSS = `
  :root{
    --color-primary:#1e40af;
    --color-primary-dark:#1e3a8a;
    --color-primary-light:#3b82f6;
    --color-secondary:#3b82f6;
    --color-accent:#ec4899;
    --color-accent-dark:#db2777;
    --color-accent-light:#f472b6;
  }
  *,*::before,*::after{box-sizing:border-box;}
  html,body,#root{height:100%;width:100%;max-width:100%;margin:0;}
  body{font-family:System,Inter,Poppins,sans-serif;-webkit-font-smoothing:antialiased;overflow-x:hidden;}

  .flex-1{flex:1 1 0%}.flex-2{flex:2 1 0%}.flex-row{flex-direction:row}.flex-col{flex-direction:column}
  .flex-wrap{flex-wrap:wrap}.flex-shrink-0{flex-shrink:0}
  .items-center{align-items:center}.items-start{align-items:flex-start}.items-end{align-items:flex-end}.items-baseline{align-items:baseline}
  .justify-center{justify-content:center}.justify-between{justify-content:space-between}.justify-end{justify-content:flex-end}.justify-start{justify-content:flex-start}
  .px-2{padding-left:0.5rem;padding-right:0.5rem}.px-3{padding-left:0.75rem;padding-right:0.75rem}.px-4{padding-left:1rem;padding-right:1rem}.px-6{padding-left:1.5rem;padding-right:1.5rem}.px-8{padding-left:2rem;padding-right:2rem}
  .py-1{padding-top:0.25rem;padding-bottom:0.25rem}.py-2{padding-top:0.5rem;padding-bottom:0.5rem}.py-3{padding-top:0.75rem;padding-bottom:0.75rem}.py-4{padding-top:1rem;padding-bottom:1rem}.py-6{padding-top:1.5rem;padding-bottom:1.5rem}.py-8{padding-top:2rem;padding-bottom:2rem}.py-10{padding-top:2.5rem;padding-bottom:2.5rem}.py-12{padding-top:3rem;padding-bottom:3rem}.py-20{padding-top:5rem;padding-bottom:5rem}
  .p-2{padding:0.5rem}.p-4{padding:1rem}.p-5{padding:1.25rem}.p-6{padding:1.5rem}.pt-6{padding-top:1.5rem}
  .mb-1{margin-bottom:0.25rem}.mb-2{margin-bottom:0.5rem}.mb-3{margin-bottom:0.75rem}.mb-4{margin-bottom:1rem}.mb-6{margin-bottom:1.5rem}.mb-8{margin-bottom:2rem}.mb-10{margin-bottom:2.5rem}.mt-10{margin-top:2.5rem}.mt-20{margin-top:5rem}
  .mt-0\\.5{margin-top:0.125rem}.mt-2{margin-top:0.5rem}.mt-3{margin-top:0.75rem}.mt-4{margin-top:1rem}.mt-8{margin-top:2rem}
  .ml-0{margin-left:0}.ml-1{margin-left:0.25rem}.ml-2{margin-left:0.5rem}.ml-3{margin-left:0.75rem}.mr-1{margin-right:0.25rem}.mr-2{margin-right:0.5rem}.-ml-2{margin-left:-0.5rem}.-mr-2{margin-right:-0.5rem}
  .w-full{width:100%}.w-5{width:1.25rem}.w-10{width:2.5rem}.w-12{width:3rem}.w-32{width:8rem}.w-48{width:12rem}.w-\\[48\\%\\]{width:48%}
  .h-1\\.5{height:0.375rem}.h-6{height:1.5rem}.h-10{height:2.5rem}.h-12{height:3rem}.h-px{height:1px}
  .bg-white{background-color:#fff}.bg-white\\/95{background-color:rgba(255,255,255,0.95)}.min-h-screen{min-height:100vh}.min-h-\\[420px\\]{min-height:420px}.min-h-\\[500px\\]{min-height:500px}.bg-gray-50{background-color:#f9fafb}.bg-gray-100{background-color:#f3f4f6}.bg-gray-200{background-color:#e5e7eb}
  .bg-primary{background-color:var(--color-primary,#1e40af)}.bg-primary\\/10{background-color:rgba(30,64,175,.1)}.bg-primary\\/20{background-color:rgba(30,64,175,.2)}
  .bg-secondary{background-color:#3b82f6}.bg-error{background-color:#ef4444}.bg-danger{background-color:#ef4444}
  .text-primary{color:var(--color-primary,#1e40af)}.text-accent{color:var(--color-accent,#ec4899)}.text-error{color:#ef4444}.text-white{color:#fff}
  .text-gray-500{color:#6b7280}.text-gray-600{color:#4b5563}.text-gray-700{color:#374151}.text-gray-900{color:#111827}
  .text-xs{font-size:0.75rem}.text-sm{font-size:0.875rem}.text-base{font-size:1rem}.text-lg{font-size:1.125rem}.text-xl{font-size:1.25rem}.text-2xl{font-size:1.5rem}.text-3xl{font-size:1.875rem}.text-4xl{font-size:2.25rem}.text-5xl{font-size:3rem}
  .font-medium{font-weight:500}.font-semibold{font-weight:600}.font-bold{font-weight:700}
  .rounded{border-radius:0.25rem}.rounded-lg{border-radius:0.5rem}.rounded-xl{border-radius:0.75rem}.rounded-2xl{border-radius:1rem}.rounded-3xl{border-radius:1.5rem}.rounded-b-3xl{border-bottom-left-radius:1.5rem;border-bottom-right-radius:1.5rem}.rounded-full{border-radius:9999px}
  .border{border-width:1px}.border-2{border-width:2px}.border-t{border-top-width:1px}.border-b{border-bottom-width:1px}
  .border-blue-100{border-color:#dbeafe}.border-gray-100{border-color:#f3f4f6}.border-gray-200{border-color:#e5e7eb}.border-gray-300{border-color:#d1d5db}.border-primary{border-color:#1e40af}
  .shadow-sm{box-shadow:0 1px 2px 0 rgb(0 0 0/0.05)}.shadow-md{box-shadow:0 4px 6px -1px rgb(0 0 0/0.1),0 2px 4px -1px rgb(0 0 0/0.06)}.shadow-lg{box-shadow:0 10px 15px -3px rgb(0 0 0/0.1),0 4px 6px -2px rgb(0 0 0/0.05)}.shadow-xl{box-shadow:0 20px 25px -5px rgb(0 0 0/0.1),0 8px 10px -6px rgb(0 0 0/0.1)}
  .gap-2{gap:0.5rem}.gap-3{gap:0.75rem}.gap-4{gap:1rem}
  .space-y-2>*+*{margin-top:0.5rem}
  .text-center{text-align:center}.min-w-48{min-width:12rem}.min-w-80{min-width:20rem}
  .tracking-tight{letter-spacing:-0.025em}
  .overflow-hidden{overflow:hidden}
  .active\\:bg-gray-100:active{background-color:#f3f4f6}.active\\:bg-primary\\/20:active{background-color:rgba(30,64,175,.2)}
  .cursor-pointer{cursor:pointer}.opacity-90{opacity:0.9}

  @keyframes fade-in{0%{opacity:0}100%{opacity:1}}
  @keyframes slide-up{0%{transform:translateY(10px);opacity:0}100%{transform:translateY(0);opacity:1}}
  @keyframes scale-in{0%{transform:scale(0.95);opacity:0}100%{transform:scale(1);opacity:1}}
  .animate-fade-in{animation:fade-in 0.3s ease-out forwards}
  .animate-slide-up{animation:slide-up 0.35s ease-out forwards}
  .animate-scale-in{animation:scale-in 0.25s ease-out forwards}
`;

export function WebTailwindStyles() {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = FALLBACK_CSS;
    document.head.appendChild(style);
  }, []);
  return null;
}
