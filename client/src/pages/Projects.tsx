import React, { useState, useEffect, useRef } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { Project } from '../types'
import { 
  ArrowBigDownDashIcon, 
  EyeIcon, 
  EyeOffIcon, 
  FullscreenIcon, 
  LaptopIcon, 
  Loader2Icon, 
  MessageSquareIcon, 
  SaveIcon, 
  SmartphoneIcon, 
  TabletIcon, 
  XIcon 
} from 'lucide-react'
//import { dummyConversations, dummyProjects, dummyVersion } from '../assets/assets'
import Sidebar from '../components/Sidebar';
import ProjectPreview, { type ProjectPreviewRef } from '../components/ProjectPreview';
import api from '@/configs/axios';
import { toast } from 'sonner';
import { authClient } from '@/lib/auth-client';

const Projects = () => {
  const { projectId } = useParams()
  const navigate = useNavigate()
  const {data:session, isPending} = authClient.useSession();

  const [project, setProject] = useState<Project | null>(null)
  const [loading, setLoading] = useState(true)
  const [isGenerating, setIsGenerating] = useState(true)
  const [device, setDevice] = useState<'phone' | 'tablet' | 'desktop'>("desktop")
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  // This ref allows us to call getCode() inside the ProjectPreview child
  const previewRef = useRef<ProjectPreviewRef>(null)
/*
  const fetchProject = async () => {
    const foundProject = dummyProjects.find(p => p.id === projectId)
    // Simulating API delay
    setTimeout(() => {
      if (foundProject) {
        setProject({ ...foundProject, conversation: dummyConversations, versions: dummyVersion });
        setLoading(false);
        setIsGenerating(!!foundProject.current_code ? false : true);
      }
    }, 2000)
  }
*/

const fetchProject = async () => {
    try {
      const { data } = await api.get(`/api/user/project/${projectId}`);
      setProject(data.project);
      setIsGenerating(data.project.current_code ? false : true)
      setLoading(false)
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error.message)
      console.log(error)
    }
  
  }
/*
  const saveProject = async () => {
    setIsSaving(true);
    // Logic to save project code to database
    setTimeout(() => setIsSaving(false), 1000);
  }
*/

const saveProject = async () => {
    if(!previewRef.current) return;
    const code = previewRef.current.getCode();
    if(!code) return;
    setIsSaving(true);
    try {
      const { data } = await api.put(`/api/project/save/${projectId}`, {code});
      toast.success(data.message)
    } catch (error: any) {;
      toast.error(error?.response?.data?.message || error.message);
      console.log(error);
    }finally{
      setIsSaving(false);
    }
  }

  const downloadCode = () => {
    // Uses the ref to get the CLEANED code from the iframe
    const code = previewRef.current?.getCode() || project?.current_code;
    if (!code || isGenerating) return;

    const element = document.createElement('a');
    const file = new Blob([code], { type: "text/html" });
    element.href = URL.createObjectURL(file);
    element.download = "index.html";
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  }

  const togglePublish = async () => {
    /*
    if (project) {
      setProject({ ...project, isPublished: !project.isPublished });
    }
    */
    try {
      const { data } = await api.put(`/api/user/publish-toggle/${projectId}`);
      toast.success(data.message)
      setProject((prev)=> prev ? ({...prev, isPublished: !prev.isPublished}): null)
    } catch (error: any) {;
      toast.error(error?.response?.data?.message || error.message);
      console.log(error);
    } 
  }

  /*
  useEffect(() => {
    fetchProject()
  }, [projectId])
  */

  useEffect(() => {
    if(session?.user){
      fetchProject()
    }else if(!isPending && !session?.user) {
      navigate("/");
      toast("please login to your project");
    }
  }, [session?.user])

  useEffect(()=>{
     if(project && !project.current_code){
      const intervalId = setInterval(fetchProject, 10000);
      return ()=>clearInterval(intervalId);
    }
  }, [project])


  if (loading) {
    return (
      <div className='flex items-center justify-center h-screen bg-gray-900'>
        <Loader2Icon className='size-7 animate-spin text-violet-400' />
      </div>
    )
  }

  return project ? (
    <div className='flex flex-col h-screen w-full bg-gray-900 text-white'>
      {/* Builder Navbar */}
      <div className='flex max-sm:flex-col sm:items-center gap-4 px-4 py-2 border-b border-gray-800'>
        {/* Left: Logo & Project Info */}
        <div className='flex items-center gap-2 sm:min-w-90'>
          <img src="/favicon.svg" alt="logo" className='h-6 cursor-pointer' onClick={() => navigate('/')} />
          <div className='max-w-64 sm:max-w-xs'>
            <p className='text-sm font-medium capitalize truncate'>{project.name}</p>
            <p className='text-xs text-gray-400 -mt-0.5'>Reviewing last saved version</p>
          </div>
          <div className='sm:hidden flex-1 flex justify-end'>
            {isMenuOpen ? 
              <XIcon onClick={() => setIsMenuOpen(false)} className='size-6 cursor-pointer' /> : 
              <MessageSquareIcon onClick={() => setIsMenuOpen(true)} className='size-6 cursor-pointer' />
            }
          </div>
        </div>

        {/* Middle: Device Toggles */}
        <div className='hidden sm:flex gap-2 bg-gray-950 p-1.5 rounded-md border border-gray-800'>
          <SmartphoneIcon onClick={() => setDevice('phone')} className={`size-7 p-1.5 rounded cursor-pointer transition-colors ${device === 'phone' ? "bg-gray-700 text-white" : "text-gray-400 hover:text-white"}`} />
          <TabletIcon onClick={() => setDevice('tablet')} className={`size-7 p-1.5 rounded cursor-pointer transition-colors ${device === 'tablet' ? "bg-gray-700 text-white" : "text-gray-400 hover:text-white"}`} />
          <LaptopIcon onClick={() => setDevice('desktop')} className={`size-7 p-1.5 rounded cursor-pointer transition-colors ${device === 'desktop' ? "bg-gray-700 text-white" : "text-gray-400 hover:text-white"}`} />
        </div>

        {/* Right: Actions */}
        <div className='flex items-center justify-end gap-3 flex-1 text-xs sm:text-sm'>
          <button onClick={saveProject} disabled={isSaving} className='max-sm:hidden bg-gray-800 hover:bg-gray-700 text-white px-3.5 py-1.5 flex items-center gap-2 rounded border border-gray-700 transition-colors disabled:opacity-50'>
            {isSaving ? <Loader2Icon className='animate-spin' size={16} /> : <SaveIcon size={16} />} Save
          </button>

          {/* CORRECTED LINK BELOW */}
          <Link 
            target='_blank' 
            to={`/preview/${projectId}`} 
            className='flex items-center gap-2 px-4 py-1.5 rounded border border-gray-700 hover:border-gray-500 transition-colors'
          >
            <FullscreenIcon size={16} />Preview
          </Link>

          <button onClick={downloadCode} className='bg-blue-600 hover:bg-blue-500 text-white px-3.5 py-1.5 flex items-center gap-2 rounded transition-colors'>
            <ArrowBigDownDashIcon size={16} />Download
          </button>

          <button onClick={togglePublish} className='bg-indigo-600 hover:bg-indigo-500 text-white px-3.5 py-1.5 flex items-center gap-2 rounded transition-colors'>
            {project.isPublished ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
            {project.isPublished ? "Unpublish" : "Publish"}
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className='flex-1 flex overflow-hidden'>
        <Sidebar 
          isMenuOpen={isMenuOpen} 
          project={project} 
          setProject={(p) => setProject(p)} 
          isGenerating={isGenerating} 
          setIsGenerating={setIsGenerating} 
        />
        <div className='flex-1 p-2 bg-black'>
          <ProjectPreview 
            ref={previewRef} 
            project={project} 
            isGenerating={isGenerating} 
            device={device} 
          />
        </div>
      </div>
    </div>
  ) : (
    <div className='flex items-center justify-center h-screen bg-gray-900'>
      <p className='text-2xl font-medium text-gray-200'>Unable to load project!</p>
    </div>
  )
}

export default Projects