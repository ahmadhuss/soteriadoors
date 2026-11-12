import { ProjectShell } from "@/components/projects/ProjectShell";

export default function ProjectLayout({ children }: LayoutProps<"/projects/[id]">) {
  return <ProjectShell>{children}</ProjectShell>;
}
