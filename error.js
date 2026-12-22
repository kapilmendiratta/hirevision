'use client';

export default function ErrorPage({ reset }) {
  return (
    <div className="entry">
      <h1>Something went wrong</h1>
      <p>Your last change may not be saved. Try again, or reload the page.</p>
      <div><button className="btn" onClick={reset}>Try again</button></div>
    </div>
  );
}
