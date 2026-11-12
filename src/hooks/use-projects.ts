"use client";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ProjectInputDto, ProjectListParams } from "@/contracts";
import { getDashboard } from "@/services/dashboard.service";
import { createProject, getProject, getProjects, updateProject } from "@/services/projects.service";
import { queryKeys } from "./query-keys";

export function useDashboard() {
  return useQuery({ queryKey: queryKeys.dashboard, queryFn: ({ signal }) => getDashboard(signal) });
}

export function useProjects(params: ProjectListParams) {
  return useQuery({
    queryKey: queryKeys.projects.list(params),
    queryFn: ({ signal }) => getProjects(params, signal),
    placeholderData: keepPreviousData,
  });
}

export function useProject(id: string) {
  return useQuery({ queryKey: queryKeys.projects.detail(id), queryFn: ({ signal }) => getProject(id, signal) });
}

/** Refresh everything that summarises a project after any change to it. */
export function useInvalidateProject() {
  const client = useQueryClient();
  return (projectId: string, ...extra: (readonly unknown[])[]) =>
    Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.projects.detail(projectId) }),
      client.invalidateQueries({ queryKey: queryKeys.projects.all }),
      client.invalidateQueries({ queryKey: queryKeys.dashboard }),
      ...extra.map((queryKey) => client.invalidateQueries({ queryKey })),
    ]);
}

export function useCreateProject() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: ProjectInputDto) => createProject(input),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.projects.all }),
        client.invalidateQueries({ queryKey: queryKeys.dashboard }),
      ]),
  });
}

export function useUpdateProject(id: string) {
  const invalidate = useInvalidateProject();
  return useMutation({
    mutationFn: (input: ProjectInputDto) => updateProject(id, input),
    onSuccess: () => invalidate(id),
  });
}
