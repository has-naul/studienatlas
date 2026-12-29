import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary, ErrorScreen } from './components/ErrorScreen';
import './index.css';

const root = createRoot(document.getElementById('root')!);

// The app and its data load separately, so that the error screen still works if they fail.
import('./App').then(
  ({ default: App }) =>
    root.render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>
    ),
  (error: unknown) => root.render(<ErrorScreen error={error} />)
);
