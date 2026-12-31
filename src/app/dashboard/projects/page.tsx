'use client';
import { withWorkspaceAccess } from '@/components/workspace-access';

import ProjectsWorkspace from '../projects-workspace';

function ProjectsPage() { return <ProjectsWorkspace />; }

export default withWorkspaceAccess(ProjectsPage);
