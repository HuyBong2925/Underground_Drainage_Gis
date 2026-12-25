'use client'

import React, { useState, useRef, useEffect } from 'react'
import { toast } from 'react-toastify'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import UploadFileIcon from '@mui/icons-material/UploadFile'

import Map, { MapProps } from './Map'
import GeoJsonEditor from './GeoJsonEditor'

export interface MapWithEditorProps extends MapProps { }

export default function MapWithEditor(props: MapWithEditorProps) {
    const { editable = true, ...restProps } = props

    const [jsonContent, setJsonContent] = useState<string>('')
    // Thêm state để trigger tính năng fly-to của map
    const [flyToTrigger, setFlyToTrigger] = useState<GeoJSON.FeatureCollection | null>(null)

    const fileInputRef = useRef<HTMLInputElement>(null)

    useEffect(() => {
        if (props.initialGeojson) {
            setJsonContent(JSON.stringify(props.initialGeojson, null, 2))
        }
    }, [props.initialGeojson])

    const handleMapGeometryChange = (geojson: GeoJSON.FeatureCollection) => {
        setJsonContent(JSON.stringify(geojson, null, 2))
        if (props.onGeometryChange) {
            props.onGeometryChange(geojson)
        }
    }

    const handleEditorChange = (newCode: string) => {
        setJsonContent(newCode)
        try {
            const parsed = JSON.parse(newCode)
            // Không tự động fly-to khi đang gõ text
            if (props.onGeometryChange) {
                props.onGeometryChange(parsed)
            }
        } catch (error) {
            // Bỏ qua lỗi parse dở dang khi đang type
        }
    }

    const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0]
        if (!file) return

        const reader = new FileReader()
        reader.onload = (e) => {
            try {
                const content = e.target?.result as string
                const parsed = JSON.parse(content)
                handleEditorChange(content)

                // Trigger fly to newly loaded geojson
                setFlyToTrigger(parsed)

                toast.success('Tải file GeoJSON thành công!')
            } catch (err) {
                toast.error('File không đúng định dạng JSON/GeoJSON hợp lệ.')
            }
        }
        reader.readAsText(file)
        event.target.value = '' // Reset input
    }

    let currentGeojson = props.initialGeojson
    try {
        currentGeojson = jsonContent ? JSON.parse(jsonContent) : null
    } catch { }

    return (
        <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
            {/* Thanh công cụ */}
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
                {editable && (
                    <Box>
                        <input
                            type="file"
                            accept=".json, .geojson"
                            ref={fileInputRef}
                            style={{ display: 'none' }}
                            onChange={handleFileUpload}
                        />
                        <Button
                            variant="contained"
                            startIcon={<UploadFileIcon />}
                            onClick={() => fileInputRef.current?.click()}
                        >
                            Tải file GeoJSON
                        </Button>
                    </Box>
                )}
            </Box>

            {/* Chia đôi màn hình: Map bên trái, Editor bên phải */}
            <Box sx={{ display: 'flex', gap: 2, height: props.height || '600px', width: '100%' }}>
                {/* Cột trái: Map */}
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Map
                        {...restProps}
                        height="100%"
                        editable={editable}
                        initialGeojson={currentGeojson}
                        onGeometryChange={handleMapGeometryChange}
                        flyToGeoJson={flyToTrigger}
                    />
                </Box>

                {/* Cột phải: Editor - Chỉ hiển thị khi cho phép chỉnh sửa */}
                {editable && (
                    <Box sx={{ flex: 1, minWidth: 0, border: '1px solid #e0e0e0', borderRadius: '12px', overflow: 'hidden' }}>
                        <GeoJsonEditor
                            value={jsonContent}
                            onChange={handleEditorChange}
                            disabled={!editable}
                        />
                    </Box>
                )}
            </Box>
        </Box>
    )
}