import type { Metadata } from "next";
import DemoClient from "./DemoClient";

export const metadata: Metadata = {
  title: "Demo building (sample data)",
  description: "Try Same Building with a fictional Toronto building. Nothing you type is stored.",
};

export default function DemoPage() {
  return <DemoClient />;
}
