import { useState } from "react";
import { Link, Outlet } from "react-router-dom";
import { versions } from "../../../backend/src/legalVersions";
import { api, cache, reset, session, task, useData } from "../services/api";
import { Logo, State, date } from "../components/ui";
import "./legal.css";

export function LegalLinks() {
  return (
    <div className="legal-links">
      <a href="/terms" target="_blank" rel="noopener">
        Điều khoản dịch vụ
      </a>
      <a href="/privacy" target="_blank" rel="noopener">
        Chính sách bảo mật
      </a>
    </div>
  );
}

export function useConsent() {
  const [checks, set] = useState({
    adult: false,
    terms: false,
    privacy: false,
  });
  const fields = {
    adult: <>Tôi xác nhận đã từ đủ 18 tuổi.</>,
    terms: (
      <>
        Tôi đồng ý với{" "}
        <a href="/terms" target="_blank" rel="noopener">
          Điều khoản dịch vụ
        </a>{" "}
        (v{versions.termsVersion}).
      </>
    ),
    privacy: (
      <>
        Tôi đã đọc{" "}
        <a href="/privacy" target="_blank" rel="noopener">
          Chính sách bảo mật
        </a>{" "}
        (v{versions.privacyVersion}) và đồng ý xử lý dữ liệu cần thiết.
      </>
    ),
  };
  return {
    valid: Object.values(checks).every(Boolean),
    consent: { ...checks, ...versions },
    controls: (
      <fieldset className="legal-consent">
        <legend>Xác nhận bắt buộc</legend>
        {(Object.keys(fields) as (keyof typeof fields)[]).map((key) => (
          <label key={key}>
            <input
              type="checkbox"
              required
              checked={checks[key]}
              onChange={(e) => set({ ...checks, [key]: e.target.checked })}
            />
            <span>{fields[key]}</span>
          </label>
        ))}
      </fieldset>
    ),
  };
}

export function ConsentGate() {
  const required = session((s) => s.user?.consentRequired);
  return required ? <Confirm /> : <Outlet />;
}

function Confirm() {
  const { controls, valid, consent } = useConsent();
  const ongoing = useData<{ _id: string; title: string }[]>("/legal/ongoing");
  const [busy, setBusy] = useState(false);
  return (
    <main className="standalone">
      <Logo />
      <section className="panel privacy-panel">
        <h1>Xác nhận để tiếp tục</h1>
        <State
          loading={ongoing.isLoading}
          error={ongoing.error}
          retry={ongoing.refetch}
        />
        {ongoing.data?.map((a) => (
          <Link className="button" key={a._id} to={"/attempt/" + a._id}>
            Tiếp tục làm bài · {a.title}
          </Link>
        ))}
        {controls}
        <button
          className="primary"
          disabled={!valid || busy}
          onClick={async () => {
            setBusy(true);
            await task(async () => {
              await api.post("/legal/accept", { consent });
              cache.clear();
              session.setState((s) => ({
                user: s.user && { ...s.user, consentRequired: false },
              }));
            }, "Đã ghi nhận xác nhận");
            setBusy(false);
          }}
        >
          Xác nhận và tiếp tục
        </button>
        <a href="mailto:admin@foxlabs.id.vn">Liên hệ admin@foxlabs.id.vn</a>
        <button
          disabled={busy}
          onClick={() =>
            task(async () => {
              await api.post("/auth/logout");
              reset();
              location.assign("/login");
            }, "")
          }
        >
          Đăng xuất
        </button>
      </section>
    </main>
  );
}

export function PrivacyPanel() {
  const history =
    useData<
      { acceptedAt: string; termsVersion: string; privacyVersion: string }[]
    >("/legal/history");
  return (
    <section className="panel privacy-panel">
      <h2>Quyền riêng tư</h2>
      <LegalLinks />
      <h3>Lịch sử chấp thuận</h3>
      <State
        loading={history.isLoading}
        error={history.error}
        retry={history.refetch}
      />
      {history.data
        ?.slice()
        .reverse()
        .map((h) => (
          <p key={h.acceptedAt}>
            {date(h.acceptedAt)} · Đủ 18 tuổi ·{" "}
            <a
              href={"/terms?version=" + h.termsVersion}
              target="_blank"
              rel="noopener"
            >
              Điều khoản v{h.termsVersion}
            </a>{" "}
            ·{" "}
            <a
              href={"/privacy?version=" + h.privacyVersion}
              target="_blank"
              rel="noopener"
            >
              Bảo mật và xử lý dữ liệu v{h.privacyVersion}
            </a>
          </p>
        ))}
      <h3>Yêu cầu về dữ liệu cá nhân</h3>
      <p>
        Chọn nội dung và gửi email đến admin@foxlabs.id.vn để được xác minh và
        hỗ trợ.
      </p>
      <div className="privacy-actions">
        {[
          "Cung cấp dữ liệu cá nhân",
          "Chỉnh sửa dữ liệu",
          "Xóa tài khoản",
          "Rút lại sự đồng ý",
        ].map((label) => (
          <a
            className="button"
            key={label}
            href={
              "mailto:admin@foxlabs.id.vn?subject=" +
              encodeURIComponent("FoxExam · " + label)
            }
          >
            {label}
          </a>
        ))}
      </div>
    </section>
  );
}
