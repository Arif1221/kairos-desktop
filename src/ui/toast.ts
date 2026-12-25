import { create } from "zustand";

type Action = { label: string; run: () => void };
type Toast = { id: number; text: string; action?: Action };
type Toasts = { list: Toast[]; show: (text: string, action?: Action) => void; hide: (id: number) => void };

let next = 1;
export const useToasts = create<Toasts>((set) => ({
  list: [],
  show: (text, action) => {
    const id = next++;
    set((s) => ({ list: [...s.list.filter((t) => t.text !== text).slice(-2), { id, text, action }] }));
    setTimeout(() => useToasts.getState().hide(id), action ? 7000 : 2800); // time to reach Undo
  },
  hide: (id) => set((s) => ({ list: s.list.filter((t) => t.id !== id) })),
}));
export const toast = (text: string, action?: Action) => useToasts.getState().show(text, action);
