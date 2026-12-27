import { motion } from 'motion/react';

import Modal from '@codaco/fresco-ui/Modal';
import { exitTween } from '@codaco/fresco-ui/motion';
import Spinner from '@codaco/fresco-ui/Spinner';

const ProtocolLoadingOverlay = ({ open }: { open: boolean }) => (
  <Modal open={open} onOpenChange={() => {}}>
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: exitTween }}
      className="fixed inset-0 z-1000 flex items-center justify-center"
    >
      <Spinner />
    </motion.div>
  </Modal>
);

export default ProtocolLoadingOverlay;
