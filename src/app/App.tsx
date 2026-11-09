import { CircleAlertIcon, LoaderCircleIcon, LogInIcon, LogOutIcon, RefreshCwIcon, SearchIcon } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Row } from "../server";
import { api, type Data, type Portfolio } from "./api";
import { Dashboard } from "./Dashboard";
import { Detail } from "./Detail";
import { nf, sek, stockHref } from "./format";

const useHash = () =>
  useSyncExternalStore(
    (cb) => {
      addEventListener("hashchange", cb);
      return () => removeEventListener("hashchange", cb);
    },
    () => location.hash,
  );

export function App() {
  const [data, setData] = useState<Data | null>(null);
  const [user, setUser] = useState<string | null>(null);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);
  const [buying, setBuying] = useState<Row | null>(null);
  const hash = useHash();

  const signIn = async (name: string | null) => {
    setUser(name);
    setPortfolio(name ? await api<Portfolio>("/api/portfolio") : null);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: load once on mount
  useEffect(() => {
    api<Data>("/api/stocks").then(setData, (e: Error) => setError(e.message));
    api<{ username: string }>("/api/me").then(
      (me) => signIn(me.username),
      () => {}, // not logged in
    );
  }, []);

  const rows = data?.rows ?? [];
  // Detail view lives at #/stock/<id>; hides the dashboard while open
  const id = /^#\/stock\/(.+)$/.exec(hash)?.[1];
  const stock = id ? rows.find((r) => r.id === decodeURIComponent(id)) : undefined;
  useEffect(() => {
    if (stock) scrollTo(0, 0);
  }, [stock]);

  const scan = async () => {
    setScanning(true);
    setError("");
    try {
      setData(await api<Data>("/api/scan", {}));
    } catch (e) {
      setError(`Analysen misslyckades: ${(e as Error).message}. Visar tidigare data.`);
    } finally {
      setScanning(false);
    }
  };

  const buy = async (r: Row, shares: number) => {
    try {
      setError("");
      setPortfolio(await api<Portfolio>("/api/buy", { id: r.id, shares }));
    } catch (e) {
      setError(`Köpet misslyckades: ${(e as Error).message}`);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1800px] flex-col gap-3 px-4 pt-3 pb-4 sm:px-[clamp(16px,2.5vw,48px)]">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3 pb-1">
        <a href="#/" className="flex flex-1 items-center gap-3">
          <Logo />
          <h1 className="font-heading text-xl font-semibold tracking-tight">Aurora</h1>
        </a>
        <Search rows={rows} />
        <div className="flex flex-1 items-center justify-end gap-2">
          {user ? (
            <>
              <span className="font-medium">{user}</span>
              <Button
                variant="ghost"
                onClick={async () => {
                  await api("/api/logout", {});
                  await signIn(null);
                }}
              >
                <LogOutIcon />
                Logga ut
              </Button>
            </>
          ) : (
            <SignIn onSignIn={signIn} />
          )}
          <Button onClick={scan} disabled={scanning}>
            {scanning ? <LoaderCircleIcon className="animate-spin" /> : <RefreshCwIcon />}
            {scanning ? "Analyserar…" : "Kör analys"}
          </Button>
        </div>
      </header>

      {error && (
        <Alert variant="destructive" role="alert">
          <CircleAlertIcon />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {data && rows.length === 0 && (
        <p className="py-6 text-muted-foreground">
          Ingen data än. Tryck på <b>Kör analys</b>.
        </p>
      )}

      {stock ? (
        <Detail key={stock.id} row={stock} />
      ) : (
        rows.length > 0 && <Dashboard rows={rows} portfolio={user ? portfolio : null} canBuy={!!user} onBuy={setBuying} />
      )}

      <BuyDialog row={buying} onClose={() => setBuying(null)} onBuy={buy} />
    </div>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className="size-8 flex-none">
      <rect width="32" height="32" className="fill-primary" />
      <path
        d="M6 23c4-1 6-6 8-11s5-7 12-6M6 27c5-2 8-7 10-11 2-3 5-5 10-4"
        fill="none"
        className="stroke-primary-foreground"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Search({ rows }: { rows: Row[] }) {
  const [q, setQ] = useState("");
  const go = (text: string) => {
    const s = text.trim().toLowerCase();
    if (!s) return;
    const r =
      rows.find((x) => `${x.ticker} · ${x.name}`.toLowerCase() === s || x.ticker.toLowerCase() === s) ??
      rows.find((x) => `${x.ticker} ${x.name}`.toLowerCase().includes(s));
    if (r) {
      location.hash = stockHref(r.id);
      setQ("");
    }
  };
  return (
    <search className="relative max-w-md flex-[2_1_240px]">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(q);
        }}
      >
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          list="qlist"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            // A datalist pick arrives without a typing inputType: go straight there
            const t = (e.nativeEvent as InputEvent).inputType;
            if (!t || t === "insertReplacementText") go(e.target.value);
          }}
          placeholder="Sök aktie…"
          aria-label="Sök aktie"
          autoComplete="off"
          className="pl-8"
        />
        <datalist id="qlist">
          {rows.map((r) => (
            <option key={r.id} value={`${r.ticker} · ${r.name}`} />
          ))}
        </datalist>
      </form>
    </search>
  );
}

function SignIn({ onSignIn }: { onSignIn: (name: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const send = async (action: "login" | "register") => {
    const f = form.current!;
    if (!f.reportValidity()) return;
    const v = new FormData(f);
    try {
      setError("");
      const r = await api<{ username: string }>(`/api/${action}`, { username: v.get("username"), password: v.get("password") });
      f.reset();
      setOpen(false);
      await onSignIn(r.username);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button variant="outline" />}>
        <LogInIcon />
        Logga in
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64">
        <form
          ref={form}
          className="flex flex-col gap-3"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            send("login");
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="user">Användarnamn</Label>
            <Input id="user" name="username" autoComplete="username" required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="pass">Lösenord</Label>
            <Input id="pass" name="password" type="password" placeholder="Minst 8 tecken" autoComplete="current-password" required />
          </div>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => send("register")}>
              Registrera
            </Button>
            <Button type="submit">Logga in</Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}

function BuyDialog({ row, onClose, onBuy }: { row: Row | null; onClose: () => void; onBuy: (r: Row, shares: number) => void }) {
  const [n, setN] = useState("1");
  const last = useRef<Row | null>(null);
  if (row) last.current = row; // keep content during the close animation
  const r = row ?? last.current;
  useEffect(() => {
    if (row) setN("1");
  }, [row]);
  const shares = Math.floor(Number(n));
  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        {r && (
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (shares > 0) {
                onBuy(r, shares);
                onClose();
              }
            }}
          >
            <DialogHeader>
              <DialogTitle>Köp {r.name}</DialogTitle>
              <DialogDescription>{nf(r.price ?? 0)} SEK per aktie. Hur många aktier?</DialogDescription>
            </DialogHeader>
            <Input type="number" min={1} step={1} required autoFocus aria-label="Antal aktier" value={n} onChange={(e) => setN(e.target.value)} />
            {shares > 0 && r.price != null && <p className="text-muted-foreground">Totalt {sek(shares * r.price)} SEK</p>}
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>Avbryt</DialogClose>
              <Button type="submit">Köp</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
