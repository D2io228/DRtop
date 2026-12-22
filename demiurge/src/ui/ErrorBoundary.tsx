import { Component, type ReactNode } from 'react';
import { t } from '../engine/strings';
import { Button } from './Button';
import { Icon } from './Icon';

interface Props {
  children: ReactNode;
  onError: (error: unknown) => void;
  onRetry: () => void;
}

export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    this.props.onError(error);
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="panel panel-crash" role="alert">
        <Icon id="warning" />
        <span>{t('fault.panel')}</span>
        <Button tip={{ title: t('fault.panel.retry'), desc: t('fault.panel.retry.desc') }} onClick={this.retry}>
          {t('fault.panel.retry')}
        </Button>
      </div>
    );
  }

  private readonly retry = (): void => {
    this.props.onRetry();
    this.setState({ failed: false });
  };
}
