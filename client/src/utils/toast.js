import { toast } from 'react-toastify';

const DEFAULT_OPTIONS = {
  position: 'top-right',
  autoClose: 4000,
  pauseOnHover: true,
  closeOnClick: true,
};

export const notify = {
  success(message, options = {}) {
    return toast.success(message, { ...DEFAULT_OPTIONS, ...options });
  },
  error(message, options = {}) {
    return toast.error(message, { ...DEFAULT_OPTIONS, autoClose: 5500, ...options });
  },
  info(message, options = {}) {
    return toast.info(message, { ...DEFAULT_OPTIONS, ...options });
  },
  warning(message, options = {}) {
    return toast.warn(message, { ...DEFAULT_OPTIONS, ...options });
  },
};
