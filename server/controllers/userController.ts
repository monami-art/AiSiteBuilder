import { Request, Response } from 'express';
import prisma from '../lib/prisma.js';
import openai from '../configs/openai.ts';
import Stripe from 'stripe';

// Get user Credits
export const getUserCredits = async (req: Request, res: Response) => {
    try {
        const userId = req.userId;
        if (!userId) {
            return res.status(401).json({ message: 'unauthorized' });
        }

        const user = await prisma.user.findUnique({
            where: { id: userId }
        })

        return res.json({ credits: user?.credits || 0 })

    } catch (error: any) {
        console.log(error.code || error.message);
        return res.status(500).json({ message: error.message });
    }
}

// Controller project to create new Project
export const createUserProject = async (req: Request, res: Response) => {
    const userId = req.userId;
    try {
        const { initial_prompt } = req.body;
        if (!userId) {
            return res.status(401).json({ message: 'unauthorized' });
        }

        const user = await prisma.user.findUnique({
            where: { id: userId }
        })

        if (user && user.credits < 5) {
            return res.status(403).json({ message: 'add credits to create more projects' });
        }

        // Create new project
        const project = await prisma.websiteProject.create({
            data: {
                name: initial_prompt.length > 50 ? initial_prompt.substring(0, 47) + '...' : initial_prompt,
                initial_prompt,
                userId
            }
        })

        await prisma.user.update({
            where: { id: userId },
            data: { totalCreation: { increment: 1 } }
        })

        await prisma.conversation.create({
            data: {
                role: 'user',
                content: initial_prompt,
                projectId: project.id
            }
        })

        await prisma.user.update({
            where: { id: userId },
            data: { credits: { decrement: 5 } }
        })

        // --- CRITICAL FIX ---
        // We send the response here so the frontend can redirect to the project page.
        res.json({ projectId: project.id });

        /** * IMPORTANT: The code below runs ASYNCHRONOUSLY in the background.
         * We MUST NOT use 'res' anymore. We use a try/catch block inside 
         * this background process to handle errors without crashing the server.
         */
        (async () => {
            try {
                // Enhance user prompt
                const promptEnhanceResponse = await openai.chat.completions.create({
                    model: "kwaipilot/kat-coder-pro",
                    max_tokens: 2000, // Limit tokens to what you can afford
                    messages: [
                        {
                            role: 'system',
                            content: `You are a prompt enhancement specialist...` // truncated for clarity
                        },
                        {
                            role: 'user',
                            content: initial_prompt
                        }
                    ]
                })

                const enhancedPrompt = promptEnhanceResponse.choices[0].message.content;

                await prisma.conversation.create({
                    data: {
                        role: 'assistant',
                        content: `I've enhanced your prompt to: "${enhancedPrompt}"`,
                        projectId: project.id
                    }
                })

                await prisma.conversation.create({
                    data: {
                        role: 'assistant',
                        content: 'now generating your website...',
                        projectId: project.id
                    }
                })

                // Generate website code
                const codeGenerationResponse = await openai.chat.completions.create({
                    model: "kwaipilot/kat-coder-pro",
                    max_tokens: 4000, // Limit tokens to what you can afford
                    messages: [
                        {
                            role: 'system',
                            content: `You are an expert web developer...` // truncated for clarity
                        },
                        {
                            role: 'user',
                            content: enhancedPrompt || ''
                        }
                    ]
                })

                const code = codeGenerationResponse.choices[0].message.content || '';

                if (!code) {
                    await prisma.conversation.create({
                        data: {
                            role: 'assistant',
                            content: "Unable to generate the code, please try again",
                            projectId: project.id
                        }
                    })
                    await prisma.user.update({
                        where: { id: userId },
                        data: { credits: { increment: 5 } }
                    })
                    return; // Exit background function
                }

                const cleanedCode = code.replace(/```[a-z]*\n?/gi, '').replace(/```$/g, '').trim();

                const version = await prisma.version.create({
                    data: {
                        code: cleanedCode,
                        description: 'initial_version',
                        projectId: project.id
                    }
                })

                await prisma.conversation.create({
                    data: {
                        role: 'assistant',
                        content: "I've created your website! You can now preview it.",
                        projectId: project.id
                    }
                })

                await prisma.websiteProject.update({
                    where: { id: project.id },
                    data: {
                        current_code: cleanedCode,
                        current_version_index: version.id
                    }
                })
            } catch (bgError) {
                console.error("Background Generation Error:", bgError);
                // Refund credits if background generation fails
                await prisma.user.update({
                    where: { id: userId },
                    data: { credits: { increment: 5 } }
                })
            }
        })();

    } catch (error: any) {
        console.log(error.code || error.message);
        // Guard: Only send error if headers haven't been sent yet
        if (!res.headersSent) {
            return res.status(500).json({ message: error.message });
        }
    }
}

// controller Function to Get A Single User Project
export const getUserProject = async (req: Request, res: Response) => {
    try {
        const userId = req.userId;
        if (!userId) return res.status(401).json({ message: 'unauthorized' });

        const { projectId } = req.params;
        const project = await prisma.websiteProject.findUnique({
            where: { id: projectId, userId },
            include: {
                conversation: { orderBy: { timestamp: 'asc' } },
                versions: { orderBy: { timestamp: 'asc' } }
            }
        })
        return res.json({ project })
    } catch (error: any) {
        return res.status(500).json({ message: error.message });
    }
}

// controller Function to Get All Users Projects
export const getUserProjects = async (req: Request, res: Response) => {
    try {
        const userId = req.userId;
        if (!userId) return res.status(401).json({ message: 'unauthorized' });

        const projects = await prisma.websiteProject.findMany({
            where: { userId },
            orderBy: { updatedAt: 'desc' }
        })
        return res.json({ projects })
    } catch (error: any) {
        return res.status(500).json({ message: error.message });
    }
}

// Controller Function to Toggle Project Publish
export const togglePublish = async (req: Request, res: Response) => {
    try {
        const userId = req.userId;
        if (!userId) return res.status(401).json({ message: 'unauthorized' });

        const { projectId } = req.params;
        const project = await prisma.websiteProject.findUnique({
            where: { id: projectId, userId }
        })

        if (!project) return res.status(404).json({ message: 'Project not found' })

        await prisma.websiteProject.update({
            where: { id: projectId },
            data: { isPublished: !project.isPublished }
        })

        return res.json({ message: project.isPublished ? 'Project unpublished' : 'Project Published Successfully' })
    } catch (error: any) {
        return res.status(500).json({ message: error.message });
    }
}

export const purchaseCredits = async (req: Request, res: Response) => {
    try {
        interface plan {
            credits: number;
            amount: number;
        }

        const plans = {
            basic:{credits: 100, amount: 5},
            pro:{credits: 400, amount: 19},
            enterprice:{credits: 1000, amount: 49},
        }

        const userId = req.userId;
        const {planId} = req.body as {planId: keyof typeof plans};
        const origin = req.headers.origin as string;

        const plan: plan = plans[planId]
        if(!plan){
            return res.status(404).json({message: 'Plan not found'})
        } 

        const transaction = await prisma.transaction.create({
            data: {
                userId: userId,
                planId: req.body.planId,
                amount: plan.amount,
                credits: plan.credits
            }
        })

        const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string);
        const session = await stripe.checkout.sessions.create({
            success_url: `${origin}/loading`,
            cancel_url: `${origin}`,
            line_items: [
                {
                price_data: {
                    currency: 'usd',
                    product_data: {
                        name: `AiSiteBuilder - ${plan.credits} credits`
                    },
                    unit_amount : Math.floor(transaction.amount) * 100

                },
                quantity: 1
                },
            ],
            mode: 'payment',
            metadata: {
                transactionId: transaction.id,
                appId: 'ai-site-builder'
            },
            expires_at: Math.floor(Date.now()/ 1000) + 30 * 60, // Expires in 30 minutes
            });
            return res.json({ payment_link: session.url });

    } catch (error: any) {
        console.log(error.code || error.message);
        res.status(500).json({message: error.message});
    }
 }