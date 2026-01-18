import { Request, Response } from 'express';
import Stripe from 'stripe';
import prisma from '../lib/prisma.js';

/**
 * Stripe Webhook Handler
 * * IMPORTANT: This route must receive the RAW request body from Express
 * to verify the signature. Ensure your server.ts uses express.raw() 
 * for the /api/stripe endpoint.
 */
export const stripeWebhook = async (request: Request, response: Response) => {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string);
    const endpointSecret = process.env.SRIPE_WEBHOOK_SECRET as string;

    const signature = request.headers['stripe-signature'] as string;
    let event: Stripe.Event;

    try {
        // 1. Verify the event came from Stripe
        event = stripe.webhooks.constructEvent(
            request.body,
            signature,
            endpointSecret
        );
    } catch (err: any) {
        console.error(`⚠️ Webhook signature verification failed:`, err.message);
        return response.status(400).send(`Webhook Error: ${err.message}`);
    }

    // 2. Handle the specific event
    switch (event.type) {
        case 'payment_intent.succeeded': {
            const paymentIntent = event.data.object as Stripe.PaymentIntent;

            // Fetch the checkout session to access metadata
            const sessionList = await stripe.checkout.sessions.list({
                payment_intent: paymentIntent.id
            });

            if (sessionList.data.length > 0) {
                const session = sessionList.data[0];
                const { transactionId, appId } = session.metadata as { transactionId: string; appId: string };

                // Ensure the appId matches what you set in purchaseCredits controller
                if (appId === 'ai-site-builder' && transactionId) {
                    try {
                        // Mark transaction as paid
                        const transaction = await prisma.transaction.update({
                            where: { id: transactionId },
                            data: { isPaid: true }
                        });

                        // IMPORTANT: Update user using transaction.userId
                        // (Previously you were using transactionId which would fail)
                        await prisma.user.update({
                            where: { id: transaction.userId },
                            data: { 
                                credits: { increment: transaction.credits } 
                            }
                        });

                        console.log(`✅ Credits added to user: ${transaction.userId}`);
                    } catch (dbError) {
                        console.error("❌ Database update failed during webhook:", dbError);
                    }
                }
            }
            break;
        }

        default:
            console.log(`ℹ️ Unhandled event type ${event.type}`);
    }

    // 3. Return a 200 response to Stripe to acknowledge receipt
    response.json({ received: true });
};