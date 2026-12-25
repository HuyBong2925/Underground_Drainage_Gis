// React Imports
import type { SVGAttributes } from 'react'

const Logo = (props: SVGAttributes<SVGElement>) => {
  return (
    <svg width='2.75em' height='1em' viewBox='0 0 165 60' fill='none' xmlns='http://www.w3.org/2000/svg' {...props}>
      {/* D */}
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M5,5 L5,55 L23,55 Q50,55 50,30 Q50,5 23,5 Z M14,14 L23,14 Q41,14 41,30 Q41,46 23,46 L14,46 Z'
        fill='currentColor'
      />
      {/* T */}
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M57,5 L103,5 L103,14 L85,14 L85,55 L75,55 L75,14 L57,14 Z'
        fill='currentColor'
      />
      {/* G */}
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M135,5 C120,5 111,16 111,30 C111,44 120,55 135,55 C146,55 154,49 158,41 L158,28 L136,28 L136,37 L149,37 C146,43 141,46 135,46 C124,46 120,39 120,30 C120,21 124,14 135,14 C141,14 147,18 150,23 L158,16 C153,9 145,5 135,5 Z'
        fill='currentColor'
      />
    </svg>
  )
}

export default Logo
