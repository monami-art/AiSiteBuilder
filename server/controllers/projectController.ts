import { Request, Response } from 'express'
import prisma from '../lib/prisma.js';
import openai from '../configs/openai.ts'

// --- REVISION LOGIC (FIXED) ---
export const makeRevision = async (req: Request, res: Response) => {
    const userId = req.userId;
    try {
        const { projectId } = req.params;
        const { message } = req.body;

        const user = await prisma.user.findUnique({
            where: { id: userId }
        })

        if (!userId || !user) {
            return res.status(401).json({ message: 'unauthorized' });
        }

        if (user.credits < 5) {
            return res.status(403).json({ message: 'add more credits to make changes' });
        }

        if (!message || message.trim() === '') {
            return res.status(400).json({ message: 'Please enter a valid prompt' });
        }

        const currentProject = await prisma.websiteProject.findUnique({
            where: { id: projectId, userId },
            include: { versions: true }
        })

        if (!currentProject) {
            return res.status(404).json({ message: 'Project not found' });
        }

        await prisma.conversation.create({
            data: { role: 'user', content: message, projectId }
        })

        await prisma.user.update({
            where: { id: userId },
            data: { credits: { decrement: 5 } }
        })

        const promptEnhanceResponse = await openai.chat.completions.create({
            model: "kwaipilot/kat-coder-pro",
            max_tokens: 2000,
            messages: [
                {
                    role: 'system',
                    content: `You are a prompt enhancement specialist... (Keep your original prompt here)`
                },
                { role: 'user', content: `user's request: "${message}` }
            ]
        })

        const enhancedPrompt = promptEnhanceResponse.choices[0].message.content;

        await prisma.conversation.create({
            data: {
                role: 'assistant',
                content: `I've enhanced your prompt to: "${enhancedPrompt}`,
                projectId
            }
        })

        const codeGenerationResponse = await openai.chat.completions.create({
            model: "kwaipilot/kat-coder-pro",
            max_tokens: 4000,
            messages: [
                {
                    role: 'system',
                    content: `You are an expert web developer... (Keep your original prompt here)`
                },
                {
                    role: 'user',
                    content: `Here is the current website: "${currentProject?.current_code}" The user wants this change: "${enhancedPrompt}"`
                }
            ]
        })

        const code = codeGenerationResponse.choices[0].message.content || '';

        if (!code) {
            await prisma.user.update({
                where: { id: userId },
                data: { credits: { increment: 5 } }
            });
            return res.status(500).json({ message: "Code generation failed" });
        }

        const cleanedCode = code.replace(/```[a-z]*\n?/gi, '').replace(/```$/g, '').trim();

        const version = await prisma.version.create({
            data: {
                code: cleanedCode,
                description: 'changes made',
                projectId
            }
        })

        await prisma.websiteProject.update({
            where: { id: projectId },
            data: {
                current_code: cleanedCode,
                current_version_index: version.id
            }
        })

        return res.json({ message: 'Changes made successfully' });

    } catch (error: any) {
        if (userId) {
            await prisma.user.update({
                where: { id: userId },
                data: { credits: { increment: 5 } }
            })
        }
        console.error(error);
        if (!res.headersSent) {
            return res.status(500).json({ message: error.message });
        }
    }
}

// --- ROLLBACK LOGIC (FIXED) ---
export const rollbackToVersion = async (req: Request, res: Response) => {
    try {
        const userId = req.userId;
        if (!userId) return res.status(401).json({ message: 'Unauthorized' });
        
        const { projectId, versionId } = req.params;
        const project = await prisma.websiteProject.findUnique({
            where: { id: projectId, userId },
            include: { versions: true }
        })

        if (!project) return res.status(404).json({ message: 'Project not found' });

        const version = project.versions.find((v) => v.id == versionId);
        if (!version) return res.status(404).json({ message: 'Version not found' });

        await prisma.websiteProject.update({
            where: { id: projectId, userId },
            data: { current_code: version.code, current_version_index: version.id }
        })

        return res.json({ message: 'Version rolled back' });
    } catch (error: any) {
        return res.status(500).json({ message: error.message });
    }
}

// --- RESTORED ORIGINAL FUNCTIONS ---

export const deleteProject = async (req: Request, res: Response) => {
    try {
        const userId = req.userId;
        const { projectId } = req.params;
        await prisma.websiteProject.delete({ where: { id: projectId, userId } });
        return res.json({ message: 'Project deleted successfully' });
    } catch (error: any) {
        return res.status(500).json({ message: error.message });
    }
}

export const getProjectPreview = async (req: Request, res: Response) => {
    try {
        const userId = req.userId;
        const { projectId } = req.params;
        if (!userId) return res.status(401).json({ message: 'Unauthorized' });
        
        const project = await prisma.websiteProject.findFirst({
            where: { id: projectId, userId },
            include: { versions: true }
        })
        if (!project) return res.status(404).json({ message: 'Project not found' });
        return res.json({ project });
    } catch (error: any) {
        return res.status(500).json({ message: error.message });
    }
}

export const getPublishedProjects = async (req: Request, res: Response) => {
    try {
        const project = await prisma.websiteProject.findMany({
            where: { isPublished: true },
            include: { user: true }
        })
        return res.json({ project });
    } catch (error: any) {
        return res.status(500).json({ message: error.message });
    }
}

export const getProjectById = async (req: Request, res: Response) => {
    try {
        const { projectId } = req.params;
        const project = await prisma.websiteProject.findFirst({ where: { id: projectId } });
        if (!project || project.isPublished === false || !project?.current_code) {
            return res.status(404).json({ message: 'Project not found' });
        }
        return res.json({ code: project.current_code });
    } catch (error: any) {
        return res.status(500).json({ message: error.message });
    }
}

export const saveProjectCode = async (req: Request, res: Response) => {
    try {
        const userId = req.userId;
        const { projectId } = req.params;
        const { code } = req.body;

        if (!userId) return res.status(401).json({ message: 'unauthorized' });
        if (!code) return res.status(400).json({ message: 'Code is required' });

        const project = await prisma.websiteProject.findUnique({ where: { id: projectId, userId } });
        if (!project) return res.status(404).json({ message: 'Project not found' });

        await prisma.websiteProject.update({
            where: { id: projectId },
            data: { current_code: code, current_version_index: '' }
        })
        return res.json({ message: 'Project saved successfully' });
    } catch (error: any) {
        return res.status(500).json({ message: error.message });
    }
}