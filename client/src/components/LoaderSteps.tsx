import { CircleIcon, ScanLineIcon, SquareIcon, TriangleIcon } from 'lucide-react'
import React, { useEffect, useState } from 'react'

const steps = [
    {icon: ScanLineIcon, label: "Analysing your request"},
    {icon: SquareIcon, label: "Generating layout structures"},
    {icon: TriangleIcon, label: "Assembling UI components"},
    {icon: CircleIcon, label: "Finalizing your websites"}
]

const STEP_DURATION = 45000;

const LoaderSteps = () => {

  const [current, setCurrent] = useState(0);

  useEffect(()=>{
      const interval = setInterval(()=>{
          setCurrent((s)=> (s + 1) % steps.length);
          return ()=> clearInterval(interval);
      }, STEP_DURATION);

  }, [])

  const Icon = steps[current].icon;

  return (
    <div className='w-full h-full flex flex-col items-center justify-center bg-gray-950 relative overflow-hidden text-white'>
        <div className='absolute inset-0 bg-linear-to-br from blue-500/10 via-purple-500/10 to-fuchsia-500/10 blur-3xl animate-pulse'></div>
            <div className='relative z-10 w-32 h-32 flex items-center justify-center'>
                <div className='absolute inset-0 rounded-full border border-indigo-400 animate-ping' />
                <div className='absolute inset-4 rounded-full border border-indigo-400/20' />
                <Icon className='w-8 h-8 text-white opacity-80 animate-bounce' />
            </div>
            {/* Step label -fade using transtion only (no visible start) */}
            <p key={current} className='mt-8 text-lg font-light text-white/90 tracking-wide transition-all duration-700 ease-in-out opacit-100'>
            {steps[current].label}</p>
            <p className='text-xs text-gray-400 mt-2 transition-opacity duration-700 opacity-100'>This may take around 2-3 minutes...</p>
    </div>
  )
}

export default LoaderSteps