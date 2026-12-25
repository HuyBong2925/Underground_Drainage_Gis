import React, { useCallback, useState } from 'react';
import Editor from '@monaco-editor/react';

interface Props {
    value: string;
    onChange: (value: string) => void;
    disabled?: boolean;
}

const GeoJsonEditor: React.FC<Props> = ({ value, onChange, disabled = false }) => {
    const [error, setError] = useState<string | null>(null);

    const handleEditorChange = useCallback(
        (newValue: string | undefined) => {
            if (!newValue) return;

            try {
                JSON.parse(newValue); // Validate JSON
                setError(null);
                onChange(newValue);
            } catch (e) {
                setError((e as Error).message);
                // Vẫn update text để người dùng tiếp tục gõ
                onChange(newValue);
            }
        },
        [onChange]
    );

    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', width: '100%' }}>
            {/* Header bar (Đã chuyển sang Inline Style) */}
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    backgroundColor: '#1e293b', // Màu bg-slate-800
                    borderTopLeftRadius: '12px',
                    borderTopRightRadius: '12px',
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ display: 'flex', gap: '6px' }}>
                        <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: '#ef4444' }} />
                        <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: '#eab308' }} />
                        <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: '#22c55e' }} />
                    </div>
                    <span style={{ fontSize: '12px', color: '#94a3b8', marginLeft: '8px' }}>GeoJSON Editor</span>
                </div>

                {error && (
                    <span
                        style={{ fontSize: '12px', color: '#f87171', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '200px' }}
                        title={error}
                    >
                        ⚠ {error}
                    </span>
                )}

                {!error && value && (
                    <span style={{ fontSize: '12px', color: '#34d399' }}>✓ Valid JSON</span>
                )}
            </div>

            {/* Khu vực Monaco Editor */}
            <div
                style={{
                    flex: 1,
                    border: '1px solid #e2e8f0',
                    borderTop: 'none',
                    borderBottomLeftRadius: '12px',
                    borderBottomRightRadius: '12px',
                    overflow: 'hidden',
                }}
            >
                <Editor
                    height="100%"
                    defaultLanguage="json"
                    value={value}
                    onChange={handleEditorChange}
                    theme="vs-dark"
                    options={{
                        minimap: { enabled: false },
                        fontSize: 13,
                        lineNumbers: 'on',
                        scrollBeyondLastLine: false,
                        wordWrap: 'on',
                        formatOnPaste: true,
                        readOnly: disabled,
                        automaticLayout: true, // Rất quan trọng để Editor tự resize
                    }}
                />
            </div>
        </div>
    );
};

export default GeoJsonEditor;