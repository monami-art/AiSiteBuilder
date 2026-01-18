import React, { useEffect, useRef, useState } from 'react'
import type { Message, Project, Version } from '../types';
import { BotIcon, EyeIcon, Loader2Icon, SendIcon, UserIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import api from '@/configs/axios';

interface SidebarProps {
  isMenuOpen: boolean;
  project: Project;
  setProject: (project: Project) => void;
  isGenerating: boolean;
  setIsGenerating: (isGenerating: boolean) => void;
}

const Sidebar = ({ isMenuOpen, project, setProject, isGenerating, setIsGenerating }: SidebarProps) => {
  const messageRef = useRef<HTMLDivElement>(null)
  const [input, setInput] = useState('')

  const fetchProject = async () => {
    try {
      const { data } = await api.get(`/api/user/project/${project.id}`);
      setProject(data.project);
      return data.project;
    } catch (error: any) {
      console.error(error);
    }
  }

  const handleRollback = async (versionId: string) => {
    try {
      if (!window.confirm("Rollback to this version?")) return;
      setIsGenerating(true);
      await api.post(`/api/project/rollback/${project.id}/${versionId}`);
      await fetchProject();
      toast.success("Version restored");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Rollback failed");
    } finally {
      setIsGenerating(false);
    }
  }

  const handleRevisions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isGenerating) return;

    let pollInterval: NodeJS.Timeout;
    try {
      setIsGenerating(true);
      const { data } = await api.post(`/api/project/revision/${project.id}`, { message: input });
      toast.success(data.message);
      setInput('');

      // Start Polling
      pollInterval = setInterval(async () => {
        const updatedProject = await fetchProject();
        const lastMsg = updatedProject?.conversation?.at(-1);

        if (lastMsg?.role === 'assistant' && 
           (lastMsg.content.includes("preview it") || lastMsg.content.includes("Unable to generate"))) {
          clearInterval(pollInterval);
          setIsGenerating(false);
        }
      }, 4000);
    } catch (error: any) {
      setIsGenerating(false);
      toast.error(error?.response?.data?.message || "Revision failed");
    }
  }

  useEffect(() => {
    messageRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [project.conversation.length, isGenerating])

  return (
    <div className={`h-full sm:max-w-sm rounded-xl bg-gray-900 border-gray-800 transition-all ${isMenuOpen ? 'max-sm:w-0 overflow-hidden' : 'w-full'}`}>
      <div className='flex flex-col h-full'>
        <div className='flex-1 overflow-y-auto no-scrollbar px-3 flex flex-col gap-4'>
          {[...project.conversation, ...project.versions]
            .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
            .map((item) => {
              const isMessage = 'content' in item;
              if (isMessage) {
                const msg = item as Message;
                const isUser = msg.role === 'user';
                return (
                  <div key={msg.id} className={`flex items-start gap-3 ${isUser ? "justify-end" : "justify-start"}`}>
                    {!isUser && <div className='w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center'><BotIcon className='size-5 text-white' /></div>}
                    <div className={`max-w-[80%] p-2 px-4 rounded-2xl text-sm mt-5 ${isUser ? "bg-indigo-600 text-white rounded-tr-none" : "bg-gray-800 text-gray-100 rounded-tl-none"}`}>{msg.content}</div>
                    {isUser && <div className='w-8 h-8 rounded-full bg-gray-700 flex items-center justify-center'><UserIcon className='size-5 text-gray-200' /></div>}
                  </div>
                )
              } else {
                const ver = item as Version;
                return (
                  <div key={ver.id} className='w-4/5 mx-auto my-2 p-3 rounded-xl bg-gray-800 text-gray-100 shadow flex flex-col gap-2'>
                    <div className='text-xs font-medium'>Code updated <br /><span className='text-gray-500'>{new Date(ver.timestamp).toLocaleString()}</span></div>
                    <div className='flex items-center justify-between'>
                      {project.current_version_index === ver.id ? <button className='px-3 py-1 rounded-md text-xs bg-gray-700'>Current</button> : <button onClick={() => handleRollback(ver.id)} className='px-3 py-1 rounded-md text-xs bg-indigo-500 text-white'>Rollback</button>}
                      <Link target='_blank' to={`/preview/${project.id}/${ver.id}`}><EyeIcon className='size-6 p-1 bg-gray-700 hover:bg-indigo-500 rounded' /></Link>
                    </div>
                  </div>
                )
              }
            })}
          {isGenerating && (
            <div className='flex items-start gap-3 py-4'>
              <div className='w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center'><BotIcon className='size-5 text-white' /></div>
              <div className='flex gap-1.5 items-end h-8'><span className='size-2 rounded-full animate-bounce bg-gray-600' /><span className='size-2 rounded-full animate-bounce bg-gray-600 [animation-delay:0.2s]' /><span className='size-2 rounded-full animate-bounce bg-gray-600 [animation-delay:0.4s]' /></div>
            </div>
          )}
          <div ref={messageRef} />
        </div>
        <form onSubmit={handleRevisions} className='m-3 relative'>
          <textarea onChange={(e) => setInput(e.target.value)} value={input} rows={4} placeholder='Request changes...' className='w-full p-3 rounded-xl bg-gray-800 text-white outline-none ring-1 ring-gray-700 focus:ring-indigo-500' disabled={isGenerating} />
          <button disabled={isGenerating || !input.trim()} className='absolute bottom-2.5 right-2.5 p-1.5 rounded-full bg-indigo-600 text-white disabled:opacity-50'>
            {isGenerating ? <Loader2Icon className='size-5 animate-spin' /> : <SendIcon className='size-5' />}
          </button>
        </form>
      </div>
    </div>
  )
}
export default Sidebar;