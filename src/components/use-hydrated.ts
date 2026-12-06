"use client";
import { useSyncExternalStore } from "react";
const subscribe=()=>()=>{};
const clientReady=()=>true;
const serverReady=()=>false;
// Server-rendered actions stay disabled until their client event handlers are attached.
export const useHydrated=()=>useSyncExternalStore(subscribe,clientReady,serverReady);
