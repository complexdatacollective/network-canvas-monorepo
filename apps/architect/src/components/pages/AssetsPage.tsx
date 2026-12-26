import ResourcesPage from '@codaco/protocol-builder/resourcesPage/ResourcesPage';
import { pageInsetClasses } from '~/components/ProjectNav/pageInset';

const AssetsPage = () => (
  <div className={pageInsetClasses}>
    <ResourcesPage undoScope="whileOpen" />
  </div>
);

export default AssetsPage;
