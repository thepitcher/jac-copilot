import { useState } from "react"

export default function Logo({ width = 100, height = 100 }: { width?: number; height?: number }) {
	const [iconsBaseUri] = useState(() => {
		const w = window as any
		return w.ICONS_BASE_URI || ""
	})

	return (
		<div
			className="mb-4 mt-4"
			style={{
				width: `${width}px`,
				height: `${height}px`,
				backgroundColor: "var(--vscode-foreground)",
				WebkitMaskImage: `url('${iconsBaseUri}/logo-outline-black.png')`,
				WebkitMaskRepeat: "no-repeat",
				WebkitMaskSize: "contain",
				WebkitMaskPosition: "center",
				maskImage: `url('${iconsBaseUri}/logo-outline-black.png')`,
				maskRepeat: "no-repeat",
				maskSize: "contain",
				maskPosition: "center",
			}}>
			<img src={iconsBaseUri + "/logo-outline-black.png"} alt="JAC logo" className="opacity-0" style={{ width: '100%', height: '100%' }} />
		</div>
	)
}
