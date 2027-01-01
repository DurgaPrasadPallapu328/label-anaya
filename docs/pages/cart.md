# Shopping cart

The header, mobile menu, footer **Shopping bag**, and checkout **Review cart**
open the shared **Your Bag** sidebar on the current page. Direct visits to
`/cart` redirect to `/?resumeBag=1`. The drawer opens for guests and signed-in
customers and removes the query parameter from the address bar.

## Sidebar behavior

- Add to Cart flies the bird to the bag and updates the badge without opening the drawer. Matching variants share a line.
- The badge counts all units in the bag. Each checkbox selects a product and size at its current quantity.
- **Select all** includes every available line. Each fresh opening selects all in-stock items, including after leaving an unpaid checkout. Only the account just registered in this browser can import the guest bag. Existing accounts load their saved bag even when it is empty. Signing out clears the browser bag and preserves the account bag. Out-of-stock items stay unchecked and disabled. The estimated total includes only checked items.
- When a stock check finds fewer units than requested, the bag saves the lower quantity and shows the previous and updated counts. Restocking never raises quantities automatically. Sold-out lines stay in the bag for size changes.
- The product page and bag show tracked stock in green above 10, amber at 6 to 10 and red at 1 to 5. Quantity controls stop at the available count or the 99-unit order limit. Signed-in edits save after 300 ms of inactivity.
- Signed-in carts use POST `/api/users/cart/sync` for reductions under the active cart lock. Guest carts save corrections locally. A changed checkout requires reviewing the updated total before payment.
- Payment reserves the selected items for up to five minutes. A successful order removes only purchased lines. Closing checkout or a failed payment leaves the bag intact.
- Buy Now checks out one product independently of the bag. Removing an item from the drawer requires confirmation.
- Continue Shopping closes the empty drawer and links to the homepage categories.
- Checkout prompts guests to sign in. Successful sign-in always opens the homepage with the bag closed. Customers can reopen their bag to proceed to checkout.

## Implementation

The root layout mounts the shared CartDrawer. CartDrawerButton opens it from the
footer and checkout. The redirect in next.config.ts handles old bookmarks.
The drawer and checkout share the cart store and product image component.
Guest items use local storage. Signed-in carts use the cart API.
