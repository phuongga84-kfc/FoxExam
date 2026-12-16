import { useEffect, useRef, useState } from "react";
import { api, message } from "../services/api";
type Draft = { revision: string | null; snapshot?: string; touched?: string };
export function useAuthorDraft<T>(
  exam: string,
  version: string | undefined,
  data: T,
  restore: (value: T, fields: Map<string, string | boolean>) => void,
  dirty: boolean,
  busy: boolean,
) {
  const path = "/author-drafts/" + exam;
  const form = useRef<HTMLFormElement>(null),
    revision = useRef<string | null>(null),
    chain = useRef(Promise.resolve()),
    generation = useRef(0),
    finished = useRef(false);
  const [read, setRead] = useState(false),
    [offer, setOffer] = useState<Draft>(),
    [status, show] = useState(""),
    [tick, bump] = useState(0),
    [retry, again] = useState(0);

  useEffect(() => {
    let live = true;
    api
      .get<Draft>(path)
      .then(({ data }) => {
        if (!live) return;
        revision.current = data.revision;
        if (data.snapshot) setOffer(data);
        setRead(true);
        show("");
      })
      .catch(() => {
        if (live) show("Không tải được bản nháp.");
      });
    return () => {
      live = false;
    };
  }, [path, retry]);
  const current = useRef(data);
  current.current = data;
  useEffect(() => {
    if (!read || offer || !dirty || busy || finished.current) return;
    const seq = ++generation.current;
    show("Đang chờ tự lưu…");
    const timer = setTimeout(() => {
      const fields = Array.from(form.current!.elements).flatMap((el) => {
        if (
          !(
            el instanceof HTMLInputElement ||
            el instanceof HTMLSelectElement ||
            el instanceof HTMLTextAreaElement
          ) ||
          !el.name ||
          el.type === "radio" ||
          el.name === "classes"
        )
          return [];
        return [
          [
            el.name,
            el instanceof HTMLInputElement && el.type === "checkbox"
              ? el.checked
              : el.value,
          ],
        ];
      });
      const snapshot = JSON.stringify({
        version,
        data: current.current,
        fields,
      });
      chain.current = chain.current.then(async () => {
        if (finished.current) return;
        if (seq === generation.current) show("Đang tự lưu…");
        try {
          const r = await api.put<Draft>(path, {
            revision: revision.current,
            snapshot,
          });
          revision.current = r.data.revision;
          if (seq === generation.current) show("Đã tự lưu trên máy chủ");
        } catch (err) {
          if (seq === generation.current) show("Chưa tự lưu · " + message(err));
        }
      });
    }, 850);
    return () => clearTimeout(timer);
  }, [path, read, offer, dirty, tick, busy, version]);
  async function clear() {
    await chain.current;
    if (revision.current)
      await api.delete(path, { params: { revision: revision.current } });
    revision.current = null;
    setOffer(undefined);
  }
  function recover() {
    try {
      const saved = JSON.parse(offer!.snapshot!);
      if (saved.version !== version)
        return show("Đề gốc đã thay đổi. Không thể tự khôi phục phiên bản cũ.");
      if (dirty && !confirm("Thay nội dung đang nhập bằng bản tự lưu?")) return;
      restore(saved.data, new Map(saved.fields));
      setOffer(undefined);
      requestAnimationFrame(() => {
        for (const [name, value] of saved.fields) {
          const field = form.current?.elements.namedItem(name);
          if (field instanceof HTMLInputElement && typeof value === "boolean")
            field.checked = value;
          else if (
            field instanceof HTMLInputElement ||
            field instanceof HTMLTextAreaElement ||
            field instanceof HTMLSelectElement
          )
            field.value = value;
        }
        bump((n) => n + 1);
      });
    } catch {
      show("Không thể đọc nội dung bản nháp.");
    }
  }
  return {
    form,
    offer,
    status,
    recover,
    changed: () => bump((n) => n + 1),
    retry: () => {
      if (read) bump((n) => n + 1);
      else again((n) => n + 1);
    },
    discard: async () => {
      if (confirm("Xóa bản tự lưu trên máy chủ?"))
        try {
          await clear();
          show("");
        } catch (err) {
          show(message(err));
        }
    },
    finish: async () => {
      finished.current = true;
      if (!offer) await clear();
    },
  };
}
