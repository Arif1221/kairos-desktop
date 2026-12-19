import { create } from "zustand";

type Toast = { id: number; text: string };
type Toasts = { list: Toast[]; show: (text: string) => void };

let next = 1;
export const useToasts = create<Toasts>((set) => ({
  list: [],
  show: (text) => {
    const id = next++;
    set((s) => ({ list: [...s.list.slice(-2), { id, text }] }));
    setTimeout(() => set((s) => ({ list: s.list.filter((t) => t.id !== id) })), 2800);
  },
}));
export const toast = (text: string) => useToasts.getState().show(text);
