import axios from "axios";
import { create } from "zustand";
import { QueryClient, useQuery } from "@tanstack/react-query";
import type { User } from "../types";
type Session = {
  user: User | null;
  accessToken: string | null;
  ready: boolean;
};
export const session = create<Session>(() => ({
  user: null,
  accessToken: null,
  ready: false,
}));
export const cache = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 10000 } },
});
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  withCredentials: true,
  timeout: 20000,
});
export const reset = () => {
  session.setState({ user: null, accessToken: null, ready: true });
  cache.clear();
};
api.interceptors.request.use((c) => {
  const token = session.getState().accessToken;
  if (token) c.headers.Authorization = "Bearer " + token;
  return c;
});
let pending: Promise<void> | undefined;
export function refresh() {
  return (pending ??= api
    .post("/auth/refresh")
    .then((r) => {
      session.setState({ ...r.data, ready: true });
    })
    .catch((e) => {
      if (axios.isAxiosError(e) && e.response?.status === 401) reset();
      throw e;
    })
    .finally(() => {
      pending = undefined;
    }));
}
api.interceptors.response.use(
  (r) => r,
  async (e) => {
    const c = e.config;
    if(e.response?.status===428 && !session.getState().user?.consentRequired){
      session.setState(s=>({user:s.user && {...s.user,consentRequired:true}}));
    }
    if (
      e.response?.status === 401 &&
      session.getState().user &&
      !c._retried &&
      !c.url.startsWith("/auth/")
    ) {
      c._retried = true;
      await refresh();
      return api(c);
    }
    throw e;
  },
);
export const message = (e: unknown) =>
  axios.isAxiosError(e)
    ? e.response?.data?.message || "Mất kết nối với máy chủ"
    : e instanceof Error
      ? e.message
      : "Có lỗi xảy ra";
export const get = async <T>(path: string) => (await api.get<T>(path)).data;
export const useData = <T>(path: string, enabled = true) =>
  useQuery({ queryKey: [path], queryFn: () => get<T>(path), enabled });
export const notice = create<{ text: string; error: boolean }>(() => ({
  text: "",
  error: false,
}));
let timer: ReturnType<typeof setTimeout>;
export function toast(text: string, error = false) {
  clearTimeout(timer);
  notice.setState({ text, error });
  timer = setTimeout(() => notice.setState({ text: "" }), 4500);
}
export async function task(fn: () => Promise<unknown>, success: string) {
  try {
    await fn();
    await cache.invalidateQueries();
    if (success) toast(success);
    return true;
  } catch (e) {
    toast(message(e), true);
    return false;
  }
}
