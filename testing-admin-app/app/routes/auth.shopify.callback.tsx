
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { authenticate } from "../shopify.server";
import { boundary } from "@shopify/shopify-app-react-router/server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);
  const shop = url.searchParams.get("shop");
  const host = url.searchParams.get("host");
  
  console.log('=== Callback Route Loader ===');
  console.log('URL:', url.pathname);
  console.log('shop:', shop);
  console.log('host:', host);
  console.log('All query params:', Object.fromEntries(url.searchParams));
  
  try {
    // Authenticate the request (this handles the OAuth flow)
    // This may throw a redirect response if authentication is needed or after callback
    const { session } = await authenticate.admin(request);
    
    console.log('Authentication successful');
    console.log('session:', session);
    
    // After successful authentication on callback, redirect to the embedded app
    // This prevents redirecting to admin.shopify.com which would be blocked by X-Frame-Options
    console.log('Callback detected, redirecting to app...');
    
    // Redirect to app with shop and host params for embedded app
    if (shop && host) {
      const redirectUrl = `/app?shop=${shop}&host=${encodeURIComponent(host)}`;
      console.log('Redirecting to:', redirectUrl);
      throw redirect(redirectUrl);
    }
    
    // Fallback: redirect to app with shop from session
    if (session?.shop) {
      const redirectUrl = `/app?shop=${session.shop}${host ? `&host=${encodeURIComponent(host)}` : ""}`;
      console.log('Redirecting to (fallback):', redirectUrl);
      throw redirect(redirectUrl);
    }
    
    // Final fallback: redirect to app root
    console.log('Redirecting to app root');
    throw redirect("/app");
  } catch (error) {
    console.log('Error caught:', error);
    console.log('Error type:', error instanceof Response);
    
    // If authenticate.admin() threw a redirect response, intercept it
    if (error instanceof Response) {
      const redirectUrl = error.headers.get("Location");
      console.log('Redirect URL from authenticate:', redirectUrl);
      
      // If it's trying to redirect to admin.shopify.com, replace it with our app
      if (redirectUrl && redirectUrl.includes("admin.shopify.com")) {
        console.log('Intercepting redirect to admin.shopify.com');
        // Redirect to app with shop and host params for embedded app
        if (shop && host) {
          throw redirect(`/app?shop=${shop}&host=${encodeURIComponent(host)}`);
        }
        
        // Fallback: redirect to app with shop from query params
        if (shop) {
          throw redirect(`/app?shop=${shop}${host ? `&host=${encodeURIComponent(host)}` : ""}`);
        }
        
        // Final fallback: redirect to app root
        throw redirect("/app");
      }
      
      // Re-throw other redirects (like OAuth initiation redirects)
      throw error;
    }
    
    // Re-throw non-redirect errors
    throw error;
  }
};

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};

