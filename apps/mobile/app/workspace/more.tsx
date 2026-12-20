import { SectionTitle } from '@/components/ui/text';
import { WorkspaceMenu, WorkspaceScreen } from '@/features/workspace/workspace-screen';

/** The pages outside a role's five primary destinations. */
export default function WorkspaceMoreScreen() {
  return (
    <WorkspaceScreen title="More" subtitle="Tools and settings for your role.">
      <SectionTitle>Workspace pages</SectionTitle>
      <WorkspaceMenu />
    </WorkspaceScreen>
  );
}
