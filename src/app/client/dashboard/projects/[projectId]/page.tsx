'use client';
import { withWorkspaceAccess } from '@/components/workspace-access';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ApiError, dashboardApi } from '@/app/dashboard/api';
import { useCollaborationPolling } from '@/lib/use-collaboration-polling';
import { Resource, card, root, type Project } from '../../resources';
import ClientRequirementsIntake from '../../client-requirements-intake';
import ClientClarifications from '../../client-clarifications';
import ProjectActivityPanel from '../../../../dashboard/project-activity-panel';
import { openClarifications, overviewAction, type SubmissionState } from '../../workspace-state';

type Section = 'overview' | 'intake' | 'clarifications' | 'activity';
const sections: { id: Section; label: string }[] = [{ id: 'overview', label: 'Overview' }, { id: 'intake', label: 'Requirements Intake' }, { id: 'clarifications', label: 'Clarifications' }, { id: 'activity', label: 'Activity' }];

function statusLabel(status: string) { return status === 'on_hold' ? 'On hold' : status.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase()); }
function TabIcon({ name }: { name: Section }) { const paths = { overview: <><rect height="16" rx="2" width="17" x="3.5" y="4" /><path d="M8 8h8M8 12h5M8 16h3" /></>, intake: <><path d="M6 3.5h8l4 4v13H6zM14 3.5v4h4" /><path d="M9 12h6M9 16h5" /></>, clarifications: <><path d="M5 5.5h14v10H9l-4 3v-13Z" /><path d="M8 9h8M8 12h5" /></>, activity: <><rect height="16" rx="2" width="17" x="3.5" y="4" /><path d="M8 8h8M8 12h5M8 16h3" /></> }; return <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">{paths[name]}</svg>; }
function readHash(): Section { const value = window.location.hash.replace('#', '') as Section; return sections.some((section) => section.id === value) ? value : 'overview'; }

function Details() {
  const { projectId } = useParams<{ projectId: string }>();
  return <section className="w-full min-w-0 pb-8"><Resource<Project> path={'/api/client/projects/' + encodeURIComponent(projectId)}>{(project) => <ProjectWorkspace key={project.id} project={project} />}</Resource></section>;
}

function ProjectWorkspace({ project }: { project: Project }) {
  const [active, setActive] = useState<Section>('overview');
  useEffect(() => { const update = () => setActive(readHash()); update(); window.addEventListener('hashchange', update); return () => window.removeEventListener('hashchange', update); }, []);
  useEffect(() => { const previous = document.title; document.title = `${project.name} | ARVES`; return () => { document.title = previous; }; }, [project.name]);
  function selectSection(section: Section) { history.pushState(null, '', `#${section}`); setActive(section); }
  function keyDown(event: React.KeyboardEvent<HTMLButtonElement>) { if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return; event.preventDefault(); const current = sections.findIndex((section) => section.id === active); const next = event.key === 'Home' ? 0 : event.key === 'End' ? sections.length - 1 : (current + (event.key === 'ArrowRight' ? 1 : -1) + sections.length) % sections.length; selectSection(sections[next].id); document.getElementById(`project-tab-${sections[next].id}`)?.focus(); }
  return <><nav aria-label="Project breadcrumb" className="mb-5 text-sm text-slate-400"><Link className="font-semibold text-blue-300 hover:text-blue-200" href={root + '/projects'}>My Projects</Link><span className="mx-2 text-slate-600">/</span><span className="break-words text-slate-300">{project.name}</span></nav><article className={`${card} p-5 sm:p-6`}><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div className="min-w-0"><h1 className="break-words text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">{project.name}</h1>{project.description && <p className="mt-2 max-w-3xl break-words text-sm leading-6 text-slate-400">{project.description}</p>}<div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-400"><span>Engineer: <strong className="text-slate-200">{project.engineer}</strong></span><span>Joined: <strong className="text-slate-200">{new Date(project.joined_at).toLocaleDateString()}</strong></span></div></div><span className="w-fit shrink-0 rounded-full border border-blue-400/25 bg-blue-400/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-blue-300">{statusLabel(project.status)}</span></div></article><div role="tablist" aria-label="Project sections" className="mt-7 border-b border-white/[0.1]"><div className="flex gap-1 overflow-x-auto">{sections.map((section) => <button aria-controls={`project-panel-${section.id}`} aria-selected={active === section.id} className={`inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400 ${active === section.id ? 'border-blue-400 text-blue-300' : 'border-transparent text-slate-500 hover:text-slate-200'}`} id={`project-tab-${section.id}`} key={section.id} onClick={() => selectSection(section.id)} onKeyDown={keyDown} role="tab" tabIndex={active === section.id ? 0 : -1} type="button"><TabIcon name={section.id} />{section.label}</button>)}</div></div><div aria-labelledby="project-tab-overview" hidden={active !== 'overview'} id="project-panel-overview" role="tabpanel" tabIndex={0}><ProjectOverview projectId={project.id} /></div><div aria-labelledby="project-tab-intake" hidden={active !== 'intake'} id="project-panel-intake" role="tabpanel" tabIndex={0}><ClientRequirementsIntake active={active === 'intake'} projectId={project.id} /></div><div aria-labelledby="project-tab-clarifications" hidden={active !== 'clarifications'} id="project-panel-clarifications" role="tabpanel" tabIndex={0}><ClientClarifications active={active === 'clarifications'} projectId={project.id} /></div><div aria-labelledby="project-tab-activity" hidden={active !== 'activity'} id="project-panel-activity" role="tabpanel" tabIndex={0}><ProjectActivityPanel active={active === 'activity'} clientView projectId={project.id} /></div></>;
}

function ProjectOverview({ projectId }: { projectId: string }) {
  const [submission, setSubmission] = useState<SubmissionState | null>(null);
  const [questions, setQuestions] = useState<{ id: string; count: number | null }>();
  const openCount = !submission || submission.status === 'DRAFT' ? 0
    : questions?.id === submission.id ? questions.count : null;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  async function load() {
    const current = ++requestId.current;
    const base = `/api/projects/${projectId}`;
    try {
      const items = await dashboardApi<SubmissionState[]>(`${base}/client-submissions/`);
      if (current !== requestId.current) return;
      const next = items[0] ?? null;
      setSubmission(next);
      setError('');
      setLoading(false);
      const count = await openClarifications(next, id =>
        dashboardApi<{ status: string }[]>(`${base}/clarifications/?submission_id=${encodeURIComponent(id)}`));
      if (current === requestId.current && next) setQuestions({ id: next.id, count });
    } catch (requestError) {
      if (current === requestId.current) {
        setError(requestError instanceof ApiError ? requestError.message : 'Project status could not be loaded.');
      }
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => { requestId.current++; window.clearTimeout(timer); }; }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps
  useCollaborationPolling(() => load(), { dependencyKey: `overview:${projectId}`, intervalMs: 8000 });
  if (loading) return <p className={`${card} mt-6 text-sm text-slate-400`} role="status">Loading project status…</p>;
  if (error) return <p className={`${card} mt-6 text-sm text-red-200`} role="alert">{error}<button className="ml-3 font-semibold underline" onClick={() => { setLoading(true); void load(); }} type="button">Retry</button></p>;
  const action = overviewAction(submission, openCount);
  return <section className={`${card} mt-6`}><h2 className="text-xl font-bold text-slate-100">Project overview</h2><dl className="mt-4 grid gap-3 sm:grid-cols-3"><div><dt className="text-xs text-slate-500">Intake status</dt><dd className="mt-1 text-sm font-semibold text-slate-200">{submission ? submission.status.replace('_', ' ').toLowerCase() : 'Not started'}</dd></div><div><dt className="text-xs text-slate-500">Open clarifications</dt><dd className="mt-1 text-sm font-semibold text-slate-200">{openCount ?? 'Unavailable'}</dd></div><div><dt className="text-xs text-slate-500">Next action</dt><dd className="mt-1 text-sm font-semibold text-slate-200">{action ? action[0] : openCount === null ? 'Check clarifications' : submission?.status === 'REVIEWED' ? "You're all caught up." : 'Waiting for review'}</dd></div></dl>{action && <button className="mt-5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500" onClick={() => { history.pushState(null, '', `#${action[1]}`); window.dispatchEvent(new HashChangeEvent('hashchange')); }} type="button">{action[0]}</button>}</section>;
}

export default withWorkspaceAccess(Details);
