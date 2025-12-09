import express from 'express';
import crypto from 'crypto';
// import cors from 'cors';

const app = express();
const SHOPIFY_APP_CLIENT_ID = '';
const SHOPIFY_APP_CLIENT_SECRET = '';
const IS_EMBEDDED_APP = true; // Set to false if your app is never embedded

app.use(express.json());

// Helper function to sanitize shop domain
function sanitizeShop(shop) {
	if (!shop) return null;
	
	// Remove protocol if present
	let sanitized = shop.replace(/^https?:\/\//, '');
	
	// Remove trailing slash
	sanitized = sanitized.replace(/\/$/, '');
	
	// Ensure it's a valid myshopify.com domain
	if (!sanitized.includes('.myshopify.com') && !sanitized.includes('.')) {
		sanitized = `${sanitized}.myshopify.com`;
	}
	
	return sanitized;
}

// Add CSP header based on Shopify guidelines
function addCSPHeader(req, res) {
	const shop = sanitizeShop(req.query.shop);
	
	if (IS_EMBEDDED_APP && shop) {
		res.setHeader(
			'Content-Security-Policy',
			`frame-ancestors https://${encodeURIComponent(
				shop,
			)} https://admin.shopify.com https://*.spin.dev https://admin.myshopify.io https://admin.shop.dev;`,
		);
		console.log('CSP header set for embedded app, shop:', shop);
	} else {
		res.setHeader('Content-Security-Policy', `frame-ancestors 'none';`);
		console.log('CSP header set to none');
	}
}

// CSP Headers Middleware
function cspHeadersMiddleware(req, res, next) {
	addCSPHeader(req, res);
	next();
}

app.get('/auth/shopify/redirect', cspHeadersMiddleware, (req, res) => {
  // TODO: verify the hmac.
  
  console.log('=== OAuth Redirect Started ===');
  console.log('Shop:', req.query.shop);
  console.log('Query params:', req.query);
  console.log('Protocol:', req.protocol); // warning this was returning http instead of https
  console.log('Host:', req.get('host'));
  
  // Build redirect URI dynamically from the request
  const redirectUri = `https://${req.get('host')}/auth/shopify/callback`;
  console.log('Redirect URI:', redirectUri);
  
  const url = new URL(`https://${req.query.shop}/admin/oauth/authorize`);
	url.searchParams.set('client_id', SHOPIFY_APP_CLIENT_ID);
	url.searchParams.set('redirect_uri', redirectUri);
	url.searchParams.set('scope', 'read_orders,write_orders,read_products,write_products');
	const nonce = crypto.randomBytes(16).toString("hex");
	url.searchParams.set('state', nonce);
	console.log('State (nonce):', nonce);
	console.log('OAuth URL:', url.toString());
	// TODO: Save the state for later.
	console.log('Redirecting to Shopify OAuth...');
	res.redirect(url.toString());
})

app.get('/auth/shopify/callback', cspHeadersMiddleware, async (req, res) => {
	// TODO: verify the hmac.
	console.log('=== OAuth Callback Received ===');
	console.log('All query params:', req.query);
	
	const {
		shop,
		code,
		host,
		embedded,
	} = req.query
 
	console.log('Shop:', shop);
	console.log('Code:', code ? `${code.substring(0, 10)}...` : 'missing');
	console.log('Host:', host);
	console.log('Embedded:', embedded);
 
	// Hit the token endpoint to obtain the access token.
	const tokenUrl = `https://${shop}/admin/oauth/access_token`;
	console.log('Requesting access token from:', tokenUrl);
	
	const tokenResponse = await fetch(tokenUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: `code=${code}&client_id=${SHOPIFY_APP_CLIENT_ID}&client_secret=${SHOPIFY_APP_CLIENT_SECRET}`,
	  }
  )
  
  console.log('Token response status:', tokenResponse.status);
  console.log('Token response ok:', tokenResponse.ok);
  
  // TODO: handle errors
	const json = await tokenResponse.json()
	console.log('Token response data:', {
		hasAccessToken: !!json.access_token,
		scope: json.scope,
		expiresIn: json.expires_in,
		hasAssociatedUser: !!json.associated_user
	});
 
	const scope = json.scope
	const accessToken = json.access_token
 
	console.log(`✅ Success! Access token for ${shop} obtained.`);
	console.log('Access token:', accessToken ? `${accessToken.substring(0, 20)}...` : 'missing');
  
	// Redirect to app UI following Shopify guidelines
	// Check if app is embedded and handle redirect accordingly
	console.log('=== Determining Redirect ===');
	console.log('IS_EMBEDDED_APP:', IS_EMBEDDED_APP);
	console.log('embedded !== "1":', embedded !== "1");
	console.log('Should redirect to embedded:', IS_EMBEDDED_APP && embedded !== "1");
	
	if (IS_EMBEDDED_APP && embedded !== "1") {
		// Redirect to embedded app URL
		// The host parameter is base64-encoded without padding
		console.log('Redirecting to embedded app URL...');
		let hostDecoded;
		try {
			// Add padding if needed for base64 decoding
			let hostPadded = host;
			while (hostPadded.length % 4) {
				hostPadded += '=';
			}
			hostDecoded = Buffer.from(hostPadded, 'base64').toString('utf-8');
			console.log('Decoded host:', hostDecoded);
		} catch (error) {
			console.error('❌ Error decoding host:', error);
			return res.status(400).send('Invalid host parameter');
		}
		
		const embeddedUrl = `https://${hostDecoded}/apps/${SHOPIFY_APP_CLIENT_ID}/`;
		console.log('Embedded URL:', embeddedUrl);
		return res.redirect(embeddedUrl);
	} else {
		// Redirect to app URL with shop and host parameters
		console.log('Redirecting to app URL...');
		const sanitizedHost = host ? encodeURIComponent(host) : '';
		const appUrl = `/?shop=${shop}&host=${sanitizedHost}`;
		console.log('App URL:', appUrl);
		return res.redirect(appUrl);
	}
})

app.listen(process.env.PORT || 3000, () => {
  console.log('Servidor backend corriendo');
});