# Shopping cart

The header, mobile menu, footer **Shopping bag**, and checkout **Review cart**
open the shared **Your Bag** sidebar on the current page. Direct visits to
`/cart` redirect to `/?resumeBag=1`. The drawer opens for guests and signed-in
customers and removes the query parameter from the address bar.

## Sidebar behavior

- Add to Cart opens the drawer after the bag animation. Matching variants share a line.
- Quantity changes update the badge and estimated total. Removing an item requires confirmation.
- Continue Shopping closes the empty drawer and links to the homepage categories.
- Checkout prompts guests to sign in and reopens their bag after login. Signed-in customers can proceed to checkout when their items are available.

## Implementation

The root layout mounts the shared CartDrawer. CartDrawerButton opens it from the
footer and checkout. The redirect in next.config.ts handles old bookmarks.
The drawer and checkout share the cart store and product image component.
Guest items use local storage. Signed-in carts use the cart API.
