import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected UI error.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F7F6F2]">
          <div className="max-w-md w-full bg-white border border-[#D4DFE2] rounded-xl p-6 shadow-sm">
            <h2 className="font-display text-xl font-bold text-[#0F2C33] mb-2">
              Something went wrong
            </h2>
            <p className="text-sm text-[#4A5D62] mb-4">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-[#0F2C33] text-white text-sm font-medium cursor-pointer"
            >
              Reload workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

