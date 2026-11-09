import { cn } from "cn";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TINT, type Tone } from "./format";

export function Panel({
  title,
  note,
  action,
  className,
  children,
}: {
  title: ReactNode;
  note?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {note && <CardDescription>{note}</CardDescription>}
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col">{children}</CardContent>
    </Card>
  );
}

/** Tinted status badge: buy/sell/hold, or neutral. */
export function Pill({ tone, className, children }: { tone: Tone; className?: string; children: ReactNode }) {
  return <Badge className={cn(TINT[tone], className)}>{children}</Badge>;
}
