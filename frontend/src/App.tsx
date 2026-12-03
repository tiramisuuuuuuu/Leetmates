import type { ReactNode } from "react";
import { BsPeopleFill } from "react-icons/bs";
import { LuIdCard } from "react-icons/lu";
import { IoSettingsOutline } from "react-icons/io5";
import "./App.css";

const LEETCODE_URL = "https://leetcode.com/problemset/";

function SideTab({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center p-0.5 pr-1.5 pl-1 bg-cream border border-clay border-r-0 rounded-l-[5px] align-middle">
      {children}
    </span>
  );
}

function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-2.5">
      <span className="shrink-0 w-5 h-5 rounded-full bg-clay text-white text-[11px] font-bold flex items-center justify-center mt-0.5">
        {n}
      </span>
      <div className="flex flex-col gap-0.5">
        <p className="text-[13px] font-bold text-ink leading-tight">{title}</p>
        <div className="text-xs text-ink-muted leading-snug">{children}</div>
      </div>
    </li>
  );
}

function App() {
  return (
    <div className="flex flex-col">
      {/* Title bar, matching the in-page window */}
      <div className="w-full h-6 bg-[#291f19] border-b border-black/30 flex items-center gap-1 px-2 select-none">
        <img src="/windowIcon.svg" alt="" className="w-6" draggable={false} />
        <p className="text-[11px] text-cream/90 tracking-tight">Leetmates</p>
      </div>

      <div className="bg-cream m-2 mt-1.5 rounded-lg border border-ink flex flex-col gap-3 p-4">
        <div className="flex items-center gap-3">
          <img
            src="/lmlogo.png"
            alt="Leetmates logo"
            className="w-12 h-12 rounded-full border border-ink"
          />
          <div className="flex flex-col">
            <p className="text-xl font-bold text-ink leading-tight">
              LEETMATES
            </p>
            <p className="text-xs text-ink-muted">
              Find friends. Solve together.
            </p>
          </div>
        </div>

        <div className="h-px bg-ink/15" />

        <p className="text-[11px] font-semibold uppercase tracking-wider text-clay-dark">
          How to use
        </p>

        <ol className="flex flex-col gap-3 m-0 p-0 list-none">
          <Step n={1} title="Go to LeetCode">
            Leetmates lives on leetcode.com. Open any LeetCode page to get
            started.
          </Step>
          <Step n={2} title="Click the Leetmates bubble">
            Look for the round{" "}
            <img
              src="/lmlogo.png"
              alt=""
              className="inline w-4 h-4 rounded-full border border-ink align-text-bottom"
            />{" "}
            logo in the bottom-right corner of the page. Click it to open the
            window. Drag the top bar to move it.
          </Step>
          <Step n={3} title="Sign in">
            Log in or create an account, then finish setting up your profile.
          </Step>
          <Step n={4} title="Find your leetmates">
            Use the tabs on the right side of the window:
            <span className="flex flex-col gap-1 mt-1.5">
              <span className="flex items-center gap-1.5">
                <SideTab>
                  <BsPeopleFill size={12} className="text-clay-dark" />
                </SideTab>
                Friends: add friends and accept requests
              </span>
              <span className="flex items-center gap-1.5">
                <SideTab>
                  <LuIdCard size={12} className="text-clay-dark" />
                </SideTab>
                Profile: edit your profile
              </span>
              <span className="flex items-center gap-1.5">
                <SideTab>
                  <IoSettingsOutline size={12} className="text-clay-dark" />
                </SideTab>
                Settings: notifications and appearance
              </span>
            </span>
          </Step>
        </ol>

        <a
          href={LEETCODE_URL}
          target="_blank"
          rel="noreferrer"
          className="w-full flex items-center justify-center bg-clay hover:bg-clay-dark text-white text-xs font-semibold rounded-md py-1.5 no-underline"
        >
          Open LeetCode
        </a>
      </div>
    </div>
  );
}

export default App;
