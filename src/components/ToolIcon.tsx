import * as Icons from "lucide-react";

export default function ToolIcon({ name, size = 20 }: { name: string; size?: number }) {
  const Icon = (Icons as unknown as Record<string, React.ComponentType<{ size?: number; strokeWidth?: number }>>)[name] || Icons.Wrench;
  return <Icon size={size} strokeWidth={1.8} />;
}
