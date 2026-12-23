import { Component, type ErrorInfo, type ReactNode } from 'react'

type ErrorBoundaryProps = {
  children: ReactNode
}

type ErrorBoundaryState = {
  hasError: boolean
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Renderer failed to render.', error, errorInfo.componentStack)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#0b1115] px-6 text-center text-[#d7e1e8]">
          <div>
            <h1 className="text-lg font-semibold">MarbleOS hit an error</h1>
            <p className="mt-2 max-w-md text-sm leading-6 text-[#92a1ad]">
              Restart the app to get back to your workspace.
            </p>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
