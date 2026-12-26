type Props = { children: string; accept: string; multiple?: boolean; className?: string; onFiles: (files: File[]) => void };

export default function Pick({ children, accept, multiple, className = 'btn', onFiles }: Props) {
  return (
    <label className={className}>
      {children}
      <input
        type="file" className="sr" accept={accept} multiple={multiple}
        onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ''; }}
      />
    </label>
  );
}
