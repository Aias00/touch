export function Main({ children }: { children: React.ReactNode }) {
  return (
    <div className="@container/main flex flex-1 flex-col px-4 py-8 md:px-6">
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6">
        {children}
      </div>
    </div>
  );
}
