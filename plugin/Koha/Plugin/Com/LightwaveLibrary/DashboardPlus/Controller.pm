package Koha::Plugin::Com::LightwaveLibrary::DashboardPlus::Controller;

use Modern::Perl;
use Mojo::Base 'Mojolicious::Controller';

use C4::Context;
use Try::Tiny;

=head2 circulation_today

Today's checkouts, renewals and checkins for every library, counted from the
statistics table. Libraries with no activity are listed with zeros.

=cut

sub circulation_today {
    my $c = shift->openapi->valid_input or return;

    return try {
        my $rows = C4::Context->dbh->selectall_arrayref(
            q{
                SELECT b.branchcode,
                       b.branchname,
                       COALESCE( SUM( s.type = 'issue'  ), 0 ) AS checkouts,
                       COALESCE( SUM( s.type = 'renew'  ), 0 ) AS renewals,
                       COALESCE( SUM( s.type = 'return' ), 0 ) AS checkins
                  FROM branches b
             LEFT JOIN statistics s
                    ON s.branch = b.branchcode
                   AND s.datetime >= CURDATE()
                   AND s.datetime <  CURDATE() + INTERVAL 1 DAY
              GROUP BY b.branchcode, b.branchname
              ORDER BY b.branchname
            },
            { Slice => {} }
        );

        my @libraries = map {
            my $r = $_;
            my %n = map { $_ => 0 + $r->{$_} } qw(checkouts renewals checkins);
            {
                library_id => $r->{branchcode},
                name       => $r->{branchname},
                %n,
                total => $n{checkouts} + $n{renewals} + $n{checkins},
            }
        } @$rows;

        return $c->render( status => 200, openapi => { libraries => \@libraries } );
    }
    catch {
        $c->unhandled_exception($_);
    };
}

1;
